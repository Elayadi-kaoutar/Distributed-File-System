/**
 * FileTree.java
 *
 * The directory tree of the distributed file system, kept in memory by the
 * naming server, and the list of registered storage servers. It implements
 * every file and directory operation of the service interface and sends the
 * matching commands to the storage servers.
 *
 * Every operation is synchronized on the tree, which protects its structure.
 * Clients lock the objects they use with lock and unlock, through the
 * per-object FairLock; these never block while holding the tree monitor.
 */
package naming;

import common.PathUtil;

import java.io.FileNotFoundException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

public class FileTree {
    private final Node root = Node.root();
    private final List<StorageInfo> servers = new ArrayList<>();

    /**
     * Registers a storage server and merges its files into the tree.
     * A file is added, with its missing parent directories, unless it is a
     * duplicate: the path already exists (as a file or as a directory), or one
     * of its parents is a file. Invalid paths and the root "/" are ignored.
     *
     * @return the files the storage server must delete locally.
     * @throws IllegalStateException if this storage server is already registered.
     */
    public synchronized List<String> register(StorageInfo server, String[] files) {
        if (servers.contains(server)) {
            throw new IllegalStateException("This storage client already registered.");
        }
        servers.add(server);

        List<String> duplicates = new ArrayList<>();
        for (String path : files) {
            List<String> parts = PathUtil.split(path);
            if (parts == null || parts.isEmpty()) {
                continue; // invalid path or root: silently ignored
            }
            if (!insertFile(parts, server)) {
                duplicates.add(path);
            }
        }
        return duplicates;
    }

    /**
     * Tells whether the path is a directory.
     *
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the path does not exist.
     */
    public synchronized boolean isDirectory(String path) throws FileNotFoundException {
        return findExisting(parse(path)).directory;
    }

    /**
     * Lists the names of the children of a directory.
     *
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the path is not an existing directory.
     */
    public synchronized String[] list(String path) throws FileNotFoundException {
        Node node = findExisting(parse(path));
        if (!node.directory) {
            throw new FileNotFoundException("given path does not refer to a directory.");
        }
        return node.children.keySet().toArray(new String[0]);
    }

    /**
     * Picks a storage server hosting the file.
     *
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the path is not an existing file.
     */
    public synchronized StorageInfo getStorage(String path) throws FileNotFoundException {
        Node node = findExisting(parse(path));
        if (node.directory) {
            throw new FileNotFoundException("given path does not refer to a file.");
        }
        return node.storages.get(ThreadLocalRandom.current().nextInt(node.storages.size()));
    }

    /**
     * Creates a directory in the tree. Storage servers are not involved: they
     * create directories on demand when they create a file.
     *
     * @return false if the path is the root or already exists.
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the parent directory does not exist.
     */
    public synchronized boolean createDirectory(String path) throws FileNotFoundException {
        List<String> parts = parse(path);
        if (parts.isEmpty()) {
            return false;
        }
        Node parent = findParentDirectory(parts);
        String name = lastOf(parts);
        if (parent.children.containsKey(name)) {
            return false;
        }
        parent.children.put(name, Node.directory(name, parent));
        return true;
    }

    /**
     * Creates a file on a randomly chosen storage server and adds it to the
     * tree. The tree is left untouched if the storage server fails.
     *
     * @return false if the path is the root, already exists, or if the
     *         storage server could not create the file.
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the parent directory does not exist.
     * @throws IllegalStateException    if no storage server is registered.
     */
    public synchronized boolean createFile(String path) throws FileNotFoundException {
        List<String> parts = parse(path);
        if (parts.isEmpty()) {
            return false;
        }
        Node parent = findParentDirectory(parts);
        String name = lastOf(parts);
        if (parent.children.containsKey(name)) {
            return false;
        }
        if (servers.isEmpty()) {
            throw new IllegalStateException(
                    "no storage servers are connected to the naming server.");
        }
        StorageInfo server = servers.get(ThreadLocalRandom.current().nextInt(servers.size()));
        if (!StorageClient.create(server, canonical(parts))) {
            return false;
        }
        parent.children.put(name, Node.file(name, parent, server));
        return true;
    }

    /**
     * Deletes a file or a directory, on every storage server hosting part of
     * it, then removes it from the tree. The tree keeps the object if a
     * storage server fails to delete it.
     *
     * @return false if the path is the root or a storage server failed.
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the path does not exist.
     */
    public synchronized boolean delete(String path) throws FileNotFoundException {
        List<String> parts = parse(path);
        if (parts.isEmpty()) {
            return false;
        }
        Node node = findExisting(parts);
        Set<StorageInfo> hosts = new LinkedHashSet<>();
        collectStorages(node, hosts);

        boolean deleted = true;
        for (StorageInfo host : hosts) {
            deleted &= StorageClient.delete(host, canonical(parts));
        }
        if (deleted) {
            node.parent.children.remove(node.name);
        }
        return deleted;
    }

    /**
     * Locks a file or directory. Every object on the path, from the root down
     * to the parent, is locked for shared access, then the object itself for
     * the requested mode, always top-down (see FairLock for the order).
     * Waiting happens outside the tree monitor. Each object is checked to be
     * still in the tree once locked, since it may have been deleted while
     * waiting for its lock.
     *
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the path does not exist; no lock is
     *                                  then left held.
     * @throws InterruptedException     if interrupted while waiting; no lock
     *                                  is then left held.
     */
    public void lock(String path, boolean exclusive)
            throws FileNotFoundException, InterruptedException {
        List<String> parts = parse(path);
        List<Node> held = new ArrayList<>(); // all locked for shared access
        try {
            root.lock.lock(parts.isEmpty() && exclusive);
            if (parts.isEmpty()) {
                return;
            }
            held.add(root);
            Node parent = root;
            for (int i = 0; i < parts.size(); i++) {
                boolean mode = i == parts.size() - 1 && exclusive;
                Node child;
                while (true) {
                    child = childOf(parent, parts.get(i));
                    if (child == null) {
                        throw new FileNotFoundException("File/path cannot be found.");
                    }
                    child.lock.lock(mode);
                    if (childOf(parent, parts.get(i)) == child) {
                        break;
                    }
                    child.lock.unlock(mode); // deleted while waiting: look again
                }
                if (i < parts.size() - 1) {
                    held.add(child);
                }
                parent = child;
            }
        } catch (FileNotFoundException | InterruptedException | RuntimeException e) {
            for (int i = held.size() - 1; i >= 0; i--) {
                held.get(i).lock.unlock(false);
            }
            throw e;
        }
    }

    /**
     * Unlocks a file or directory previously locked with lock: the object
     * itself first, then the objects above it, which were locked for shared
     * access.
     *
     * @param exclusive the mode used to lock the object.
     * @throws IllegalArgumentException if the path is invalid or cannot be
     *                                  found, or if the object is not locked
     *                                  in that mode.
     */
    public void unlock(String path, boolean exclusive) {
        List<Node> chain = chainOf(parse(path));
        if (chain == null) {
            throw new IllegalArgumentException(path + " cannot be found.");
        }
        int last = chain.size() - 1;
        chain.get(last).lock.unlock(exclusive);
        for (int i = last - 1; i >= 0; i--) {
            chain.get(i).lock.unlock(false);
        }
    }

    /** Child of a directory, or null if absent; taken under the tree monitor. */
    private synchronized Node childOf(Node parent, String name) {
        return parent.directory ? parent.children.get(name) : null;
    }

    /** The nodes from the root to the path, or null if the path is absent. */
    private synchronized List<Node> chainOf(List<String> parts) {
        List<Node> chain = new ArrayList<>();
        Node node = root;
        chain.add(node);
        for (String part : parts) {
            node = childOf(node, part);
            if (node == null) {
                return null;
            }
            chain.add(node);
        }
        return chain;
    }

    /**
     * Adds a file to the tree. Nothing is created unless the whole path can be
     * added, so a rejected file leaves no stray directory behind.
     *
     * @return false if the file is a duplicate or a file blocks its path.
     */
    private boolean insertFile(List<String> parts, StorageInfo server) {
        int last = parts.size() - 1;
        Node dir = root;
        int i = 0;

        // Walk through the parent directories that already exist.
        for (; i < last; i++) {
            Node child = dir.children.get(parts.get(i));
            if (child == null) {
                break;
            }
            if (!child.directory) {
                return false; // a file in the way
            }
            dir = child;
        }
        // All parents exist: the name itself must be free.
        if (i == last && dir.children.containsKey(parts.get(last))) {
            return false;
        }

        // Create the missing directories, then the file.
        for (; i < last; i++) {
            Node created = Node.directory(parts.get(i), dir);
            dir.children.put(created.name, created);
            dir = created;
        }
        dir.children.put(parts.get(last), Node.file(parts.get(last), dir, server));
        return true;
    }

    /** Splits a path, or throws IllegalArgumentException if it is invalid. */
    private static List<String> parse(String path) {
        List<String> parts = PathUtil.split(path);
        if (parts == null) {
            throw new IllegalArgumentException(path + " is not a valid path");
        }
        return parts;
    }

    /** Rebuilds a normalized path such as "/a/b" from its components. */
    private static String canonical(List<String> parts) {
        return "/" + String.join("/", parts);
    }

    /** Last component of a non-empty list of path components. */
    private static String lastOf(List<String> parts) {
        return parts.get(parts.size() - 1);
    }

    /** Walks the tree and returns the node at the path, or null if absent. */
    private Node find(List<String> parts) {
        Node node = root;
        for (String part : parts) {
            if (!node.directory) {
                return null;
            }
            node = node.children.get(part);
            if (node == null) {
                return null;
            }
        }
        return node;
    }

    /** Same as find, but throws FileNotFoundException if the path is absent. */
    private Node findExisting(List<String> parts) throws FileNotFoundException {
        Node node = find(parts);
        if (node == null) {
            throw new FileNotFoundException("File/path cannot be found.");
        }
        return node;
    }

    /** Finds the parent of a non-empty path, which must be a directory. */
    private Node findParentDirectory(List<String> parts) throws FileNotFoundException {
        Node parent = find(parts.subList(0, parts.size() - 1));
        if (parent == null || !parent.directory) {
            throw new FileNotFoundException("parent directory does not exist.");
        }
        return parent;
    }

    /** Adds the storage servers hosting any file under the node to the set. */
    private static void collectStorages(Node node, Set<StorageInfo> out) {
        out.addAll(node.storages);
        for (Node child : node.children.values()) {
            collectStorages(child, out);
        }
    }
}
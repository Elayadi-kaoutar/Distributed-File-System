/**
 * FileTree.java
 *
 * The directory tree of the distributed file system, kept in memory by the
 * naming server, and the list of registered storage servers. It implements
 * every file and directory operation of the service interface and sends the
 * matching commands to the storage servers.
 *
 * Thread safety relies on the per-object locks, not on a global monitor.
 * Well-behaved clients lock the objects they use with lock and unlock,
 * through the per-object FairLock, and the tree itself only holds concurrent
 * collections, so two clients can traverse the same directories at the same
 * time while they lock them for shared access. Only the registration of
 * storage servers, which no client lock covers, is serialized, by a monitor
 * of its own.
 *
 * Replication follows the policy of the specification: a shared lock on a
 * file counts as a read, and every REPLICATION_PERIOD reads the file is copied
 * to one more storage server, by the client that makes the last read, while it
 * holds its shared lock. An exclusive lock counts as a write: every copy but
 * one is deleted before the lock is granted.
 */
package naming;

import common.PathUtil;

import java.io.FileNotFoundException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ThreadLocalRandom;

public class FileTree {
    /** Number of shared locks on a file after which it is replicated once. */
    private static final int REPLICATION_PERIOD = 20;

    private final Node root = Node.root();
    /** Registered storage servers; only grows, and is read without locking. */
    private final CopyOnWriteArrayList<StorageInfo> servers = new CopyOnWriteArrayList<>();
    /**
     * Objects deleted while their client held them exclusively, by path. The
     * client still has to unlock them, but they are no longer in the tree.
     * An entry is removed by that unlock.
     */
    private final ConcurrentHashMap<String, Node> deletedLocked = new ConcurrentHashMap<>();
    /** Serializes the registrations, which clients cannot lock. */
    private final Object registrationLock = new Object();

    /**
     * Registers a storage server and merges its files into the tree.
     * A file is added, with its missing parent directories, unless it is a
     * duplicate: the path already exists (as a file or as a directory), or one
     * of its parents is a file. Invalid paths and the root "/" are ignored.
     *
     * @return the files the storage server must delete locally.
     * @throws IllegalStateException if this storage server is already registered.
     */
    public List<String> register(StorageInfo server, String[] files) {
        synchronized (registrationLock) {
            if (servers.contains(server)) {
                throw new IllegalStateException("This storage client already registered.");
            }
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
            // Offered to clients only once its files are in the tree.
            servers.add(server);
            return duplicates;
        }
    }

    /**
     * Tells whether the path is a directory.
     *
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the path does not exist.
     */
    public boolean isDirectory(String path) throws FileNotFoundException {
        return findExisting(parse(path)).directory;
    }

    /**
     * Lists the names of the children of a directory.
     *
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the path is not an existing directory.
     */
    public String[] list(String path) throws FileNotFoundException {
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
    public StorageInfo getStorage(String path) throws FileNotFoundException {
        Node node = findExisting(parse(path));
        if (node.directory) {
            throw new FileNotFoundException("given path does not refer to a file.");
        }
        List<StorageInfo> copies = new ArrayList<>(node.storages);
        return copies.get(ThreadLocalRandom.current().nextInt(copies.size()));
    }

    /**
     * Creates a directory in the tree. Storage servers are not involved: they
     * create directories on demand when they create a file.
     *
     * @return false if the path is the root or already exists.
     * @throws IllegalArgumentException if the path is invalid.
     * @throws FileNotFoundException    if the parent directory does not exist.
     */
    public boolean createDirectory(String path) throws FileNotFoundException {
        List<String> parts = parse(path);
        if (parts.isEmpty()) {
            return false;
        }
        Node parent = findParentDirectory(parts);
        String name = lastOf(parts);
        return parent.children.putIfAbsent(name, Node.directory(name, parent)) == null;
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
    public boolean createFile(String path) throws FileNotFoundException {
        List<String> parts = parse(path);
        if (parts.isEmpty()) {
            return false;
        }
        Node parent = findParentDirectory(parts);
        String name = lastOf(parts);
        if (parent.children.containsKey(name)) {
            return false;
        }
        List<StorageInfo> available = new ArrayList<>(servers);
        if (available.isEmpty()) {
            throw new IllegalStateException(
                    "no storage servers are connected to the naming server.");
        }
        StorageInfo server = available.get(ThreadLocalRandom.current().nextInt(available.size()));
        if (!StorageClient.create(server, canonical(parts))) {
            return false;
        }
        return parent.children.putIfAbsent(name, Node.file(name, parent, server)) == null;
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
    public boolean delete(String path) throws FileNotFoundException {
        List<String> parts = parse(path);
        if (parts.isEmpty()) {
            return false;
        }
        Node node = findExisting(parts);
        Set<StorageInfo> hosts = new LinkedHashSet<>();
        collectStorages(node, hosts);

        // The client will unlock this path after the deletion: keep the node
        // reachable for that unlock.
        String key = canonical(parts);
        boolean held = node.lock.isExclusivelyHeld();
        if (held) {
            deletedLocked.put(key, node);
        }
        boolean deleted = true;
        for (StorageInfo host : hosts) {
            deleted &= StorageClient.delete(host, key);
        }
        if (deleted) {
            node.parent.children.remove(node.name, node);
        } else if (held) {
            deletedLocked.remove(key, node);
        }
        return deleted;
    }

    /** The registered storage servers. */
    public List<StorageInfo> getServers() {
        return new ArrayList<>(servers);
    }

    /**
     * Renames or moves a file or directory. The root is locked exclusively,
     * so no client holds a lock meanwhile (the caller must hold none).
     *
     * @return false if the move is not possible or a storage server failed.
     */
    public boolean move(String from, String to)
            throws FileNotFoundException, InterruptedException {
        List<String> src = parse(from);
        List<String> dst = parse(to);
        if (src.isEmpty() || dst.isEmpty()
                || (dst.size() >= src.size() && dst.subList(0, src.size()).equals(src))) {
            return false; // root, same path, or a directory into itself
        }
        root.lock.lock(true);
        try {
            Node node = findExisting(src);
            Node parent = findParentDirectory(dst);
            String name = lastOf(dst);
            if (parent.children.containsKey(name)) {
                return false;
            }
            Set<StorageInfo> hosts = new LinkedHashSet<>();
            collectStorages(node, hosts);
            List<StorageInfo> done = new ArrayList<>();
            for (StorageInfo host : hosts) {
                if (!StorageClient.move(host, canonical(src), canonical(dst))) {
                    for (StorageInfo moved : done) {
                        StorageClient.move(moved, canonical(dst), canonical(src));
                    }
                    return false;
                }
                done.add(host);
            }
            parent.children.put(name, copyNode(node, name, parent));
            node.parent.children.remove(node.name, node);
            return true;
        } finally {
            root.lock.unlock(true);
        }
    }

    /** Rebuilds a subtree under a new name and parent. */
    private static Node copyNode(Node node, String name, Node parent) {
        Node copy = new Node(name, node.directory, parent);
        copy.storages.addAll(node.storages);
        for (Node child : node.children.values()) {
            copy.children.put(child.name, copyNode(child, child.name, copy));
        }
        return copy;
    }

    /**
     * Locks a file or directory, then applies the replication policy: a
     * shared lock on a file counts as a read (see countRead), an exclusive
     * lock on a file as a write (see invalidate). The exclusive case is
     * completed before this method returns, so the client only writes to the
     * one copy left.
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
        Node node = acquire(parts, exclusive);
        if (node.directory) {
            return;
        }
        try {
            if (exclusive) {
                invalidate(node, canonical(parts));
            } else {
                countRead(node, parts);
            }
        } catch (RuntimeException e) {
            unlock(path, exclusive); // do not leave the client with a lock it never got
            throw e;
        }
    }

    /**
     * Takes the locks of a path: every object on the way, from the root down
     * to the parent, for shared access, then the object itself for the
     * requested mode, always top-down (see FairLock for the order). Waiting
     * happens outside the tree monitor. Each object is checked to be still in
     * the tree once locked, since it may have been deleted while waiting for
     * its lock.
     *
     * @return the locked object.
     * @throws FileNotFoundException if the path does not exist; no lock is
     *                               then left held.
     * @throws InterruptedException  if interrupted while waiting; no lock is
     *                               then left held.
     */
    private Node acquire(List<String> parts, boolean exclusive)
            throws FileNotFoundException, InterruptedException {
        List<Node> held = new ArrayList<>(); // all locked for shared access
        try {
            root.lock.lock(parts.isEmpty() && exclusive);
            if (parts.isEmpty()) {
                return root;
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
            return parent;
        } catch (FileNotFoundException | InterruptedException | RuntimeException e) {
            for (int i = held.size() - 1; i >= 0; i--) {
                held.get(i).lock.unlock(false);
            }
            throw e;
        }
    }

    /**
     * Counts a read of a file. Every REPLICATION_PERIOD reads, the file is
     * replicated, unless a replication is already running for it. The caller
     * holds a shared lock on the file.
     */
    private void countRead(Node file, List<String> parts) {
        synchronized (file) {
            file.readCount++;
            if (file.readCount < REPLICATION_PERIOD) {
                return;
            }
            file.readCount = 0;
            if (file.replicating) {
                return;
            }
            file.replicating = true;
        }
        try {
            replicate(file, canonical(parts));
        } finally {
            synchronized (file) {
                file.replicating = false;
            }
        }
    }

    /**
     * Copies a file to one storage server that does not host it yet, if there
     * is one. It runs while the calling client holds a shared lock on the
     * file, so no writer can invalidate or change the file meanwhile, while
     * other readers still read the existing copies. The new copy is published
     * only once it is complete. Since the copy is complete when the lock call
     * returns, a client never races with a replication it triggered.
     */
    private void replicate(Node file, String path) {
        List<StorageInfo> copies = new ArrayList<>(file.storages);
        List<StorageInfo> candidates = new ArrayList<>(servers);
        candidates.removeAll(copies);
        if (copies.isEmpty() || candidates.isEmpty()) {
            return; // not enough storage servers for one more copy
        }
        StorageInfo source = copies.get(ThreadLocalRandom.current().nextInt(copies.size()));
        StorageInfo target = candidates.get(ThreadLocalRandom.current().nextInt(candidates.size()));

        if (StorageClient.copy(target, source, path)) {
            file.addStorage(target);
        }
    }

    /**
     * Handles a write of a file: every copy but one is forgotten, then
     * deleted from its storage server, and the read count starts again. Called
     * while the exclusive lock is held, so no replication runs at the same
     * time (replications hold a shared lock). A copy that cannot be deleted is still dropped from the tree, so
     * a stale copy is never served.
     */
    private void invalidate(Node file, String path) {
        synchronized (file) {
            file.readCount = 0;
        }
        List<StorageInfo> copies = new ArrayList<>(file.storages);
        if (copies.size() <= 1) {
            return;
        }
        StorageInfo kept = copies.get(ThreadLocalRandom.current().nextInt(copies.size()));
        copies.remove(kept);
        file.storages.removeAll(copies);
        for (StorageInfo stale : copies) {
            StorageClient.delete(stale, path);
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
        List<String> parts = parse(path);
        Node gone = parts.isEmpty() ? null : deletedLocked.get(canonical(parts));
        if (gone != null) {
            List<Node> above = chainOf(parts.subList(0, parts.size() - 1));
            if (above != null) {
                gone.lock.unlock(exclusive); // throws if not held in that mode
                deletedLocked.remove(canonical(parts), gone);
                for (int i = above.size() - 1; i >= 0; i--) {
                    above.get(i).lock.unlock(false);
                }
                return;
            }
        }
        List<Node> chain = chainOf(parts);
        if (chain == null) {
            throw new IllegalArgumentException(path + " cannot be found.");
        }
        int last = chain.size() - 1;
        chain.get(last).lock.unlock(exclusive);
        for (int i = last - 1; i >= 0; i--) {
            chain.get(i).lock.unlock(false);
        }
    }

    /** Child of a directory, or null if absent. */
    private Node childOf(Node parent, String name) {
        return parent.directory ? parent.children.get(name) : null;
    }

    /** The nodes from the root to the path, or null if the path is absent. */
    private List<Node> chainOf(List<String> parts) {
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
            Node existing = dir.children.putIfAbsent(created.name, created);
            dir = existing == null ? created : existing;
            if (!dir.directory) {
                return false; // a client created a file there in the meantime
            }
        }
        return dir.children.putIfAbsent(parts.get(last),
                Node.file(parts.get(last), dir, server)) == null;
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
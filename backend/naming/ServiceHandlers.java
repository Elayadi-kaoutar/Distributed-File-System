/**
 * ServiceHandlers.java
 *
 * HTTP handlers of the service interface of the naming server, used by
 * clients: path validation, directory listing, file and directory creation
 * and deletion, and storage server lookup.
 */
package naming;

import com.sun.net.httpserver.HttpHandler;
import common.HttpUtil;
import common.PathUtil;
import jsonhelper.*;

import java.io.FileNotFoundException;

public class ServiceHandlers {
    private final FileTree tree;
    /** Null when authentication is disabled (no --auth): everything is open. */
    private final AuthService auth;

    public ServiceHandlers(FileTree tree) {
        this(tree, null);
    }

    public ServiceHandlers(FileTree tree, AuthService auth) {
        this.tree = tree;
        this.auth = auth;
    }

    /** Which paths a user may act on. */
    private enum Scope {
        /** Any authenticated user; the path is not checked (pure functions). */
        ANY,
        /** The user's own subtree, "/users/<name>", including its root. */
        OWN,
        /** The user's own subtree, but not its root directory itself. */
        OWN_BELOW_ROOT
    }

    /** Wraps a handler so that it requires a valid token when auth is on. */
    private HttpHandler secured(HttpHandler handler) {
        return auth == null ? handler : auth.secured(handler);
    }

    /**
     * Sends 403 and returns false if the authenticated user may not act on
     * the path. Always true when authentication is disabled.
     */
    private boolean allowed(com.sun.net.httpserver.HttpExchange exchange, String path, Scope scope)
            throws java.io.IOException {
        if (auth == null || scope == Scope.ANY) {
            return true;
        }
        String user = AuthService.userOf(exchange);
        if (user != null && AuthService.mayAccess(user, path, scope == Scope.OWN)) {
            return true;
        }
        System.err.println("403 user=" + user + " path=" + path);
        HttpUtil.sendError(exchange, 403, "SecurityException",
                "Access denied: you can only use " + (user == null ? "your own directory"
                        : AuthService.rootOf(user)) + ".");
        return false;
    }

    /** An operation on a path that answers with the object to send back. */
    private interface PathOperation {
        Object run(String path) throws FileNotFoundException;
    }



    /**
     * Builds a handler for a request carrying a path. The result of the
     * operation is sent as a 200 answer, and its exceptions are mapped to the
     * exception types of the API: IllegalArgumentException and
     * FileNotFoundException (404), IllegalStateException (409).
     */
    private HttpHandler pathHandler(PathOperation operation) {
        return pathHandler(Scope.OWN, operation);
    }

    private HttpHandler pathHandler(Scope scope, PathOperation operation) {
        return secured(HttpUtil.post(PathRequest.class, (exchange, request) -> {
            if (request.path == null) {
                HttpUtil.sendBadRequest(exchange);
                return;
            }
            if (!allowed(exchange, request.path, scope)) {
                return;
            }
            try {
                HttpUtil.sendJson(exchange, 200, operation.run(request.path));
            } catch (IllegalArgumentException e) {
                HttpUtil.sendError(exchange, 404, "IllegalArgumentException", e.getMessage());
            } catch (FileNotFoundException e) {
                HttpUtil.sendError(exchange, 404, "FileNotFoundException", e.getMessage());
            } catch (IllegalStateException e) {
                HttpUtil.sendError(exchange, 409, "IllegalStateException", e.getMessage());
            }
        }));
    }

    /** POST /is_valid_path */
    public HttpHandler isValidPath() {
        return pathHandler(Scope.ANY, path -> new BooleanReturn(PathUtil.isValid(path)));
    }

    /** POST /is_directory */
    public HttpHandler isDirectory() {
        return pathHandler(path -> new BooleanReturn(tree.isDirectory(path)));
    }

    /** POST /list */
    public HttpHandler list() {
        return pathHandler(path -> new FilesReturn(tree.list(path)));
    }

    /** POST /getstorage */
    public HttpHandler getStorage() {
        return pathHandler(path -> {
            StorageInfo storage = tree.getStorage(path);
            ServerInfo info = new ServerInfo(storage.getIp(), storage.getClientPort());
            if (auth != null) {
                info.storage_token = auth.storageToken(path);
            }
            return info;
        });
    }

    /** POST /create_directory */
    public HttpHandler createDirectory() {
        return pathHandler(path -> new BooleanReturn(tree.createDirectory(path)));
    }

    /** POST /create_file */
    public HttpHandler createFile() {
        return pathHandler(path -> new BooleanReturn(tree.createFile(path)));
    }

    /** POST /delete */
    public HttpHandler delete() {
        return pathHandler(Scope.OWN_BELOW_ROOT, path -> new BooleanReturn(tree.delete(path)));
    }
    /** POST /storages */
    public HttpHandler storages() {
        return secured(HttpUtil.post(PathRequest.class, (exchange, request) -> {
            ServerInfo[] out = tree.getServers().stream()
                    .map(s -> new ServerInfo(s.getIp(), s.getClientPort()))
                    .toArray(ServerInfo[]::new);
            HttpUtil.sendJson(exchange, 200, new StorageListReturn(out));
        }));
    }

    /** POST /rename (renames or moves) */
    public HttpHandler rename() {
        return secured(HttpUtil.post(MoveRequest.class, (exchange, request) -> {
            if (request.path == null || request.new_path == null) {
                HttpUtil.sendBadRequest(exchange);
                return;
            }
            if (!allowed(exchange, request.path, Scope.OWN_BELOW_ROOT)
                    || !allowed(exchange, request.new_path, Scope.OWN_BELOW_ROOT)) {
                return;
            }
            try {
                HttpUtil.sendJson(exchange, 200,
                        new BooleanReturn(tree.move(request.path, request.new_path)));
            } catch (IllegalArgumentException e) {
                HttpUtil.sendError(exchange, 404, "IllegalArgumentException", e.getMessage());
            } catch (FileNotFoundException e) {
                HttpUtil.sendError(exchange, 404, "FileNotFoundException", e.getMessage());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                HttpUtil.sendError(exchange, 500, "IllegalStateException", "interrupted.");
            }
        }));
    }

    /**
     * Builds the handler of /lock (acquire) or /unlock (release). The answer
     * is an empty 200 on success; exceptions are mapped to the API types:
     * IllegalArgumentException and FileNotFoundException (404).
     */
    private HttpHandler lockHandler(boolean acquire) {
        return secured(HttpUtil.post(LockRequest.class, (exchange, request) -> {
            if (request.path == null) {
                HttpUtil.sendBadRequest(exchange);
                return;
            }
            if (!allowed(exchange, request.path, Scope.OWN)) {
                return;
            }
            try {
                if (acquire) {
                    tree.lock(request.path, request.exclusive);
                } else {
                    tree.unlock(request.path, request.exclusive);
                }
                exchange.sendResponseHeaders(200, -1);
            } catch (IllegalArgumentException e) {
                HttpUtil.sendError(exchange, 404, "IllegalArgumentException", e.getMessage());
            } catch (FileNotFoundException e) {
                HttpUtil.sendError(exchange, 404, "FileNotFoundException", e.getMessage());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                HttpUtil.sendError(exchange, 500, "IllegalStateException",
                        "interrupted while waiting for the lock.");
            }
        }));
    }

    /** POST /lock */
    public HttpHandler lock() {
        return lockHandler(true);
    }

    /** POST /unlock */
    public HttpHandler unlock() {
        return lockHandler(false);
    }
}

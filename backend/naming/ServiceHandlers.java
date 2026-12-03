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

    public ServiceHandlers(FileTree tree) {
        this.tree = tree;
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
        return HttpUtil.post(PathRequest.class, (exchange, request) -> {
            if (request.path == null) {
                HttpUtil.sendBadRequest(exchange);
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
        });
    }

    /** POST /is_valid_path */
    public HttpHandler isValidPath() {
        return pathHandler(path -> new BooleanReturn(PathUtil.isValid(path)));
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
            return new ServerInfo(storage.getIp(), storage.getClientPort());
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
        return pathHandler(path -> new BooleanReturn(tree.delete(path)));
    }
    /**
     * Builds the handler of /lock (acquire) or /unlock (release). The answer
     * is an empty 200 on success; exceptions are mapped to the API types:
     * IllegalArgumentException and FileNotFoundException (404).
     */
    private HttpHandler lockHandler(boolean acquire) {
        return HttpUtil.post(LockRequest.class, (exchange, request) -> {
            if (request.path == null) {
                HttpUtil.sendBadRequest(exchange);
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
        });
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
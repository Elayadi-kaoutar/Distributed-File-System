/**
 * ServiceHandlers.java
 *
 * HTTP handlers of the service interface of the naming server, used by
 * clients: path validation, directory listing, file and directory creation
 * and deletion, and storage server lookup.
 */
package naming;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import commun.HttpUtil;
import commun.PathUtil;
import jsonhelper.BooleanReturn;
import jsonhelper.FilesReturn;
import jsonhelper.PathRequest;
import jsonhelper.ServerInfo;

import java.io.FileNotFoundException;
import java.io.IOException;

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
  /*  public HttpHandler lock() {
        return pathHandler(path->path.wait(1000));
    }
    public HttpHandler unlock() {
        return pathHandler(path->path.wait(1000));
    }*/
}
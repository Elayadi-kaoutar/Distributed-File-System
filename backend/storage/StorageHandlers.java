/**
 * StorageHandlers.java
 *
 * HTTP handlers of the storage server: size, read and write (client
 * interface) and create and delete (command interface).
 */
package storage;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import auth.StorageTokens;
import com.google.gson.Gson;
import common.HttpUtil;
import common.PathUtil;
import common.Remote;
import jsonhelper.BooleanReturn;
import jsonhelper.CopyRequest;
import jsonhelper.DataReturn;
import jsonhelper.ExceptionReturn;
import jsonhelper.PathRequest;
import jsonhelper.ReadRequest;
import jsonhelper.SizeReturn;
import jsonhelper.WriteRequest;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.net.http.HttpResponse;
import java.util.Base64;

import static common.HttpUtil.post;

public class StorageHandlers {
    private static final int CHUNK = 1 << 20; // copy by blocks of 1 MB
    private static final Gson GSON = new Gson();

    private final File root;
    private final StorageTokens tokens; // null: no token check (authentication off)

    public StorageHandlers(File root) {
        this(root, null);
    }

    public StorageHandlers(File root, StorageTokens tokens) {
        this.root = root;
        this.tokens = tokens;
    }

    /**
     * Client interface only: when tokens are enabled, the request must carry a
     * storage token issued for exactly this path. Sends 401 and returns false
     * otherwise.
     */
    private boolean authorized(HttpExchange exchange, String path) throws IOException {
        if (tokens == null) {
            return true;
        }
        String header = exchange.getRequestHeaders().getFirst("Authorization");
        if (header != null && header.length() > 7 && header.regionMatches(true, 0, "Bearer ", 0, 7)
                && tokens.verify(header.substring(7).trim(), path)) {
            return true;
        }
        exchange.getResponseHeaders().set("WWW-Authenticate", "Bearer");
        HttpUtil.sendError(exchange, 401, "AuthenticationException",
                "Missing, invalid or expired storage token.");
        return false;
    }

    /** Code run once the request is a valid POST with a parsed JSON body. */

    /**
     * Builds a handler that enforces POST, parses the JSON body (400 if
     * invalid) and then runs the given action.
     */


    /**
     * Converts a path to a local file. Sends IllegalArgumentException and
     * returns null if the path is invalid.
     */
    private File resolve(HttpExchange exchange, String path) throws IOException {
        try {
            return PathUtil.toLocalFile(root, path);
        } catch (IllegalArgumentException e) {
            HttpUtil.sendError(exchange, 404, "IllegalArgumentException", e.getMessage());
            return null;
        }
    }

    private static void notFound(HttpExchange exchange) throws IOException {
        HttpUtil.sendError(exchange, 404, "FileNotFoundException", "File/path cannot be found.");
    }

    // ---------------------------------------------------------------- client

    /** POST /storage_size */
    public HttpHandler size() {
        return post(PathRequest.class, (exchange, req) -> {
            if (!authorized(exchange, req.path)) {
                return;
            }
            File file = resolve(exchange, req.path);
            if (file == null) {
                return;
            }
            if (!file.isFile()) {
                notFound(exchange);
                return;
            }
            HttpUtil.sendJson(exchange, 200, new SizeReturn(file.length()));
        });
    }

    /** POST /storage_read */
    public HttpHandler read() {
        return post(ReadRequest.class, (exchange, req) -> {
            if (!authorized(exchange, req.path)) {
                return;
            }
            File file = resolve(exchange, req.path);
            if (file == null) {
                return;
            }
            if (!file.isFile()) {
                notFound(exchange);
                return;
            }
            if (req.offset < 0 || req.length < 0 || req.offset + req.length > file.length()) {
                HttpUtil.sendError(exchange, 404, "IndexOutOfBoundsException",
                        "Range is outside the file.");
                return;
            }
            byte[] buffer = new byte[req.length];
            try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
                raf.seek(req.offset);
                raf.readFully(buffer);
            } catch (IOException e) {
                HttpUtil.sendError(exchange, 500, "IOException", e.getMessage());
                return;
            }
            HttpUtil.sendJson(exchange, 200,
                    new DataReturn(Base64.getEncoder().encodeToString(buffer)));
        });
    }

    /** POST /storage_write */
    public HttpHandler write() {
        return post(WriteRequest.class, (exchange, req) -> {
            if (!authorized(exchange, req.path)) {
                return;
            }
            File file = resolve(exchange, req.path);
            if (file == null) {
                return;
            }
            if (!file.isFile()) {
                notFound(exchange);
                return;
            }
            if (req.offset < 0) {
                HttpUtil.sendError(exchange, 404, "IndexOutOfBoundsException",
                        "Offset is negative.");
                return;
            }
            byte[] data;
            try {
                data = Base64.getDecoder().decode(req.data);
            } catch (IllegalArgumentException | NullPointerException e) {
                HttpUtil.sendBadRequest(exchange);
                return;
            }
            try (RandomAccessFile raf = new RandomAccessFile(file, "rw")) {
                raf.seek(req.offset); // writing past the end grows the file
                raf.write(data);
            } catch (IOException e) {
                HttpUtil.sendError(exchange, 500, "IOException", e.getMessage());
                return;
            }
            HttpUtil.sendJson(exchange, 200, new BooleanReturn(true));
        });
    }

    // --------------------------------------------------------------- command

    /** POST /storage_create */
    public HttpHandler create() {
        return post(PathRequest.class, (exchange, req) -> {
            File file = resolve(exchange, req.path);
            if (file == null) {
                return;
            }
            boolean success = false;
            if (!file.equals(root) && !file.exists()) {
                File parent = file.getParentFile();
                if (parent.isDirectory() || parent.mkdirs()) {
                    try {
                        success = file.createNewFile();
                    } catch (IOException e) {
                        success = false;
                    }
                }
            }
            HttpUtil.sendJson(exchange, 200, new BooleanReturn(success));
        });
    }


    /** POST /storage_copy */
    public HttpHandler copy() {
        return post(CopyRequest.class, (exchange, req) -> {
            File file = resolve(exchange, req.path);
            if (file == null) {
                return;
            }
            if (file.equals(root) || file.isDirectory()) {
                HttpUtil.sendError(exchange, 404, "IOException", "Cannot copy onto a directory.");
                return;
            }
            try {
                String problem = copyFrom(req, file);
                if (problem != null) {
                    String type = problem.equals("FileNotFoundException")
                            ? "FileNotFoundException" : "IOException";
                    HttpUtil.sendError(exchange, 404, type, problem);
                    return;
                }
            } catch (IOException e) {
                HttpUtil.sendError(exchange, 404, "IOException", e.getMessage());
                return;
            }
            HttpUtil.sendJson(exchange, 200, new BooleanReturn(true));
        });
    }

    /**
     * Downloads the file from the other storage server into target.
     *
     * @return null on success, otherwise the exception type reported by the
     *         remote server (e.g. "FileNotFoundException").
     */
    private String copyFrom(CopyRequest req, File target) throws IOException {
        // Replication: this server reads from a peer, whose client port wants a
        // token. Both share the secret, so this server issues one itself.
        String bearer = tokens == null ? null : tokens.issue(req.path);
        HttpResponse<String> size = Remote.post(req.server_ip, req.server_port,
                "/storage_size", new PathRequest(req.path), bearer);
        if (size.statusCode() != 200) {
            return remoteError(size);
        }
        long total = GSON.fromJson(size.body(), SizeReturn.class).size;

        File parent = target.getParentFile();
        if (!parent.isDirectory() && !parent.mkdirs()) {
            throw new IOException("Cannot create parent directories.");
        }
        try (FileOutputStream out = new FileOutputStream(target)) { // truncates
            for (long offset = 0; offset < total; offset += CHUNK) {
                int length = (int) Math.min(CHUNK, total - offset);
                HttpResponse<String> part = Remote.post(req.server_ip, req.server_port,
                        "/storage_read", new ReadRequest(req.path, offset, length), bearer);
                if (part.statusCode() != 200) {
                    target.delete();
                    return remoteError(part);
                }
                out.write(Base64.getDecoder().decode(GSON.fromJson(part.body(), DataReturn.class).data));
            }
        }
        return null;
    }

    /** Extracts the exception type of a failed remote answer. */
    private static String remoteError(HttpResponse<String> response) {
        try {
            return GSON.fromJson(response.body(), ExceptionReturn.class).exception_type;
        } catch (RuntimeException e) {
            return "IOException";
        }
    }

    /** POST /storage_move */
    public HttpHandler move() {
        return post(jsonhelper.MoveRequest.class, (exchange, req) -> {
            File from = resolve(exchange, req.path);
            if (from == null) {
                return;
            }
            File to = resolve(exchange, req.new_path);
            if (to == null) {
                return;
            }
            boolean success = false;
            if (!from.equals(root) && from.exists() && !to.exists()) {
                File parent = to.getParentFile();
                if ((parent.isDirectory() || parent.mkdirs()) && from.renameTo(to)) {
                    success = true;
                    pruneEmptyParents(from.getParentFile());
                }
            }
            HttpUtil.sendJson(exchange, 200, new BooleanReturn(success));
        });
    }

    /** POST /storage_delete */
    public HttpHandler delete() {
        return post(PathRequest.class, (exchange, req) -> {
            File file = resolve(exchange, req.path);
            if (file == null) {
                return;
            }
            boolean success = false;
            if (!file.equals(root) && file.exists()) {
                success = deleteRecursively(file);
                if (success) {
                    pruneEmptyParents(file.getParentFile());
                }
            }
            HttpUtil.sendJson(exchange, 200, new BooleanReturn(success));
        });
    }

    /** Deletes a file, or a directory with everything inside it. */
    private static boolean deleteRecursively(File file) {
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursively(child);
            }
        }
        return file.delete();
    }

    /** Removes directories that became empty, going up but never the root. */
    private void pruneEmptyParents(File dir) {
        while (dir != null && !dir.equals(root)) {
            String[] content = dir.list();
            if (content == null || content.length > 0 || !dir.delete()) {
                return;
            }
            dir = dir.getParentFile();
        }
    }
}
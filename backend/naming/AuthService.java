/**
 * AuthService.java
 *
 * HTTP side of authentication and per-user isolation for the naming server's
 * service interface (enabled with --auth). The crypto and the accounts live in
 * package auth; this class only turns them into endpoints and a request filter.
 *
 *  - POST /auth/register and POST /auth/login: {username, password} ->
 *    {token, username, root, expires_at}. Login is throttled (429).
 *  - POST /auth/me (token required): -> {username, root, expires_at}.
 *  - POST /auth/logout (token required): revokes every token of the user.
 *  - Every other service request must carry "Authorization: Bearer <token>".
 *    The token is HMAC-signed and expires; the user must still exist.
 *  - Each user owns exactly one subtree, "/users/<n>". Requests on any
 *    path outside it are refused with 403. This check happens here, in the
 *    backend, so it holds no matter which client (or proxy) is in front.
 *  - /getstorage answers also carry a short-lived storage token for that one
 *    path, which the storage server requires (see {@link #storageToken}).
 */
package naming;

import auth.Keyring;
import auth.LoginThrottle;
import auth.StorageTokens;
import auth.TokenService;
import auth.UserStore;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import common.HttpUtil;
import common.PathUtil;
import jsonhelper.AuthRequest;
import jsonhelper.BooleanReturn;
import jsonhelper.TokenReturn;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Collections;
import java.util.List;
import java.util.regex.Pattern;

public final class AuthService {
    /** Exchange attributes holding the authenticated user and the expiry of their token. */
    static final String USER_ATTRIBUTE = "dfs.user";
    static final String EXPIRY_ATTRIBUTE = "dfs.exp";

    private static final String USERS_DIR = "users";
    /** Becomes a path component, so it is kept to a safe alphabet. */
    private static final Pattern USERNAME = Pattern.compile("[a-z0-9][a-z0-9_-]{2,31}");
    private static final int MIN_PASSWORD = 8;
    private static final int MAX_PASSWORD = 128; // bounds the cost of hashing

    /** Settings of the authentication layer. */
    public static final class Options {
        /** Where accounts are persisted; null keeps them in memory only. */
        public Path usersFile = Path.of("users.json");
        public long tokenTtlSeconds = 12 * 3600;
        /** Master secret; the token keys are derived from it. */
        public byte[] secret;
        /** Retired secrets whose tokens are still accepted (key rotation). */
        public List<byte[]> previousSecrets = Collections.emptyList();
    }

    private final FileTree tree;
    private final UserStore store;
    private final TokenService tokens;
    private final StorageTokens storageTokens;
    private final LoginThrottle throttle = new LoginThrottle();

    public AuthService(FileTree tree, Options options) throws IOException {
        this.tree = tree;
        this.store = new UserStore(options.usersFile);
        this.tokens = new TokenService(
                new Keyring(TokenService.KEY_LABEL, options.secret, options.previousSecrets), options.tokenTtlSeconds);
        this.storageTokens = new StorageTokens(
                new Keyring(StorageTokens.KEY_LABEL, options.secret, options.previousSecrets));
    }

    /** The directory a user is confined to. */
    public static String rootOf(String username) {
        return "/" + USERS_DIR + "/" + username;
    }

    /** Token that lets a client use a storage server for this one path (60 s). */
    public String storageToken(String path) {
        return storageTokens.issue(path);
    }

    // ---- authorization -----------------------------------------------------

    /**
     * Tells whether a user may act on a path.
     *
     * @param includeRoot whether the user's root directory itself counts
     *                    (false for operations that must not touch it, such
     *                    as deleting it).
     * @return false if the path lies outside "/users/&lt;username&gt;". An
     *         invalid path yields true, because the operation then fails on
     *         its own with the regular "invalid path" error and reaches no
     *         data.
     */
    public static boolean mayAccess(String username, String path, boolean includeRoot) {
        List<String> parts = PathUtil.split(path);
        if (parts == null) {
            return true;
        }
        if (parts.size() < 2 || !parts.get(0).equals(USERS_DIR) || !parts.get(1).equals(username)) {
            return false;
        }
        return includeRoot || parts.size() > 2;
    }

    // ---- authentication ----------------------------------------------------

    /**
     * Reads and checks the bearer token of a request.
     *
     * @return the claims, or null if the token is missing, forged, expired,
     *         revoked (issued before the user's last logout) or belongs to a
     *         deleted account.
     */
    private TokenService.Claims authenticate(HttpExchange exchange) {
        String header = exchange.getRequestHeaders().getFirst("Authorization");
        if (header == null || header.length() < 8 || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return null;
        }
        TokenService.Claims claims = tokens.verify(header.substring(7).trim());
        return claims != null && claims.ver == store.tokenVersion(claims.sub) ? claims : null;
    }

    /**
     * Wraps a service handler so it only runs for authenticated requests.
     * The user is made available to the handler through the exchange.
     */
    public HttpHandler secured(HttpHandler inner) {
        return exchange -> {
            TokenService.Claims claims = authenticate(exchange);
            if (claims == null) {
                try {
                    exchange.getResponseHeaders().set("WWW-Authenticate", "Bearer");
                    HttpUtil.sendError(exchange, 401, "AuthenticationException",
                            "Missing, invalid or expired token.");
                } finally {
                    exchange.close();
                }
                return;
            }
            exchange.setAttribute(USER_ATTRIBUTE, claims.sub);
            exchange.setAttribute(EXPIRY_ATTRIBUTE, claims.exp);
            inner.handle(exchange);
        };
    }

    /** The authenticated user of an exchange passed through {@link #secured}. */
    static String userOf(HttpExchange exchange) {
        return (String) exchange.getAttribute(USER_ATTRIBUTE);
    }

    // ---- /auth endpoints ---------------------------------------------------

    /** POST /auth/register */
    public HttpHandler register() {
        return HttpUtil.post(AuthRequest.class, (exchange, request) -> {
            if (request.username == null || !USERNAME.matcher(request.username).matches()) {
                HttpUtil.sendError(exchange, 400, "IllegalArgumentException",
                        "Username must be 3-32 characters: lowercase letters, digits, '-' or '_'.");
                return;
            }
            if (request.password == null || request.password.length() < MIN_PASSWORD
                    || request.password.length() > MAX_PASSWORD) {
                HttpUtil.sendError(exchange, 400, "IllegalArgumentException",
                        "Password must be " + MIN_PASSWORD + "-" + MAX_PASSWORD + " characters.");
                return;
            }
            if (!store.add(request.username, request.password.toCharArray())) {
                HttpUtil.sendError(exchange, 409, "IllegalStateException", "Username already taken.");
                return;
            }
            ensureRoot(request.username);
            HttpUtil.sendJson(exchange, 201, issue(request.username));
        });
    }

    /** POST /auth/login */
    public HttpHandler login() {
        return HttpUtil.post(AuthRequest.class, (exchange, request) -> {
            if (request.username == null || request.password == null
                    || request.password.length() > MAX_PASSWORD) {
                invalidCredentials(exchange);
                return;
            }
            String key = request.username + "|" + exchange.getRemoteAddress().getAddress().getHostAddress();
            long wait = throttle.retryAfter(key);
            if (wait > 0) {
                exchange.getResponseHeaders().set("Retry-After", Long.toString(wait));
                HttpUtil.sendError(exchange, 429, "TooManyRequests",
                        "Too many failed attempts. Try again in " + wait + " seconds.");
                return;
            }
            if (!store.verify(request.username, request.password.toCharArray())) {
                throttle.failure(key);
                invalidCredentials(exchange);
                return;
            }
            throttle.success(key);
            ensureRoot(request.username);
            HttpUtil.sendJson(exchange, 200, issue(request.username));
        });
    }

    /** POST /auth/me: who the token belongs to and until when. */
    public HttpHandler me() {
        return secured(exchange -> {
            try {
                if (!HttpUtil.requirePost(exchange)) {
                    return;
                }
                String user = userOf(exchange);
                long expiresAt = (Long) exchange.getAttribute(EXPIRY_ATTRIBUTE);
                HttpUtil.sendJson(exchange, 200, new TokenReturn(null, user, rootOf(user), expiresAt));
            } finally {
                exchange.close();
            }
        });
    }

    /** POST /auth/logout: every token of the user stops working, on every device. */
    public HttpHandler logout() {
        return secured(exchange -> {
            try {
                if (!HttpUtil.requirePost(exchange)) {
                    return;
                }
                store.revokeTokens(userOf(exchange));
                HttpUtil.sendJson(exchange, 200, new BooleanReturn(true));
            } finally {
                exchange.close();
            }
        });
    }

    private static void invalidCredentials(HttpExchange exchange) throws IOException {
        HttpUtil.sendError(exchange, 401, "AuthenticationException", "Invalid username or password.");
    }

    private TokenReturn issue(String username) {
        TokenService.Issued issued = tokens.issue(username, store.tokenVersion(username));
        return new TokenReturn(issued.token, username, rootOf(username), issued.expiresAt);
    }

    /**
     * Makes sure "/users/&lt;name&gt;" exists in the tree. Directories only
     * live in the naming server's memory, so an empty one is gone after a
     * restart and is re-created at the next login.
     */
    private void ensureRoot(String username) throws IOException {
        try {
            tree.createDirectory("/" + USERS_DIR);
            tree.createDirectory(rootOf(username));
        } catch (FileNotFoundException e) {
            throw new IOException("cannot create the home directory of " + username, e);
        }
    }
}

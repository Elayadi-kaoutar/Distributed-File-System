/**
 * StorageTokens.java
 *
 * Short-lived tokens that let a client talk to a storage server for ONE path.
 * The naming server issues one with every /getstorage answer (after checking
 * that the user owns the path); the storage server checks it on size, read
 * and write. They are HS256 JWTs {path, iat, exp, iss, aud=dfs-storage} and
 * share the master secret (DFS_SECRET) with the user tokens and nothing else:
 * the key is derived with its own label and the audience differs, so a user
 * token is never valid here (and the other way round).
 */
package auth;

import com.auth0.jwt.interfaces.DecodedJWT;

public final class StorageTokens {
    static final String AUDIENCE = "dfs-storage";
    public static final String KEY_LABEL = "dfs-storage-token-v1";
    private static final long TTL_SECONDS = 60;

    private final Keyring keys;

    public StorageTokens(Keyring keys) {
        this.keys = keys;
    }

    public String issue(String path) {
        long issuedAt = Jwts.now();
        return Jwts.sign(Jwts.builder(keys, AUDIENCE, issuedAt, issuedAt + TTL_SECONDS).withClaim("path", path), keys);
    }

    /** True if the token is genuine, unexpired and was issued for exactly this path. */
    public boolean verify(String token, String path) {
        DecodedJWT jwt = Jwts.verify(keys, token, AUDIENCE);
        return jwt != null && path != null && path.equals(jwt.getClaim("path").asString());
    }
}

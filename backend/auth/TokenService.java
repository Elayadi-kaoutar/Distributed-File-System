/**
 * TokenService.java
 *
 * User session tokens: HS256 JWTs {sub, ver, iat, exp, iss, aud}. "ver" is
 * the user's token version (see {@link UserStore#tokenVersion}); the caller
 * rejects a token whose version is no longer the user's current one, which
 * is how logout revokes tokens. Whether the account still exists is also the
 * caller's business (it has the {@link UserStore}).
 */
package auth;

import com.auth0.jwt.interfaces.DecodedJWT;

public final class TokenService {
    static final String AUDIENCE = "dfs-user";
    public static final String KEY_LABEL = "dfs-user-token-v1";

    /** What a valid token says. */
    public static final class Claims {
        public final String sub;
        public final int ver;
        public final long exp;

        Claims(String sub, int ver, long exp) {
            this.sub = sub;
            this.ver = ver;
            this.exp = exp;
        }
    }

    /** A freshly signed token and its expiry (epoch seconds). */
    public static final class Issued {
        public final String token;
        public final long expiresAt;

        Issued(String token, long expiresAt) {
            this.token = token;
            this.expiresAt = expiresAt;
        }
    }

    private final Keyring keys;
    private final long ttlSeconds;

    public TokenService(Keyring keys, long ttlSeconds) {
        this.keys = keys;
        this.ttlSeconds = ttlSeconds;
    }

    public Issued issue(String username, int version) {
        long issuedAt = Jwts.now();
        long expiresAt = issuedAt + ttlSeconds;
        String token = Jwts.sign(Jwts.builder(keys, AUDIENCE, issuedAt, expiresAt)
                .withSubject(username)
                .withClaim("ver", version), keys);
        return new Issued(token, expiresAt);
    }

    /** @return the claims, or null if the token is forged, malformed or expired. */
    public Claims verify(String token) {
        DecodedJWT jwt = Jwts.verify(keys, token, AUDIENCE);
        if (jwt == null || jwt.getSubject() == null || jwt.getClaim("ver").isMissing()
                || jwt.getClaim("ver").isNull() || jwt.getExpiresAt() == null) {
            return null;
        }
        Integer ver = jwt.getClaim("ver").asInt();
        if (ver == null) {
            return null;
        }
        return new Claims(jwt.getSubject(), ver, jwt.getExpiresAt().toInstant().getEpochSecond());
    }
}

/**
 * Jwts.java
 *
 * The only class that talks to the java-jwt library. Tokens are standard
 * HS256 JWTs: header {alg, typ, kid}, claims {iss, aud, iat, exp, ...}.
 * Verification pins the algorithm (the library refuses any token whose
 * header says something else, "none" included), the issuer and the audience,
 * demands an expiry, and picks the key from the token's "kid".
 */
package auth;

import com.auth0.jwt.JWT;
import com.auth0.jwt.JWTCreator;
import com.auth0.jwt.algorithms.Algorithm;
import com.auth0.jwt.exceptions.JWTVerificationException;
import com.auth0.jwt.interfaces.DecodedJWT;

import java.time.Instant;
import java.util.Date;

final class Jwts {
    static final String ISSUER = "dfs-naming";
    /** Clock difference tolerated between servers, in seconds. */
    private static final long LEEWAY_SECONDS = 5;

    private Jwts() {
    }

    /** Epoch seconds, the precision of the iat and exp claims. */
    static long now() {
        return Instant.now().getEpochSecond();
    }

    /** A builder already holding kid, issuer, audience, iat and exp. Add claims, then {@link #sign}. */
    static JWTCreator.Builder builder(Keyring keys, String audience, long issuedAt, long expiresAt) {
        return JWT.create()
                .withKeyId(keys.activeKid())
                .withIssuer(ISSUER)
                .withAudience(audience)
                .withIssuedAt(new Date(issuedAt * 1000))
                .withExpiresAt(new Date(expiresAt * 1000));
    }

    static String sign(JWTCreator.Builder builder, Keyring keys) {
        return builder.sign(Algorithm.HMAC256(keys.activeKey()));
    }

    /** @return the verified token, or null if it is malformed, forged, expired, for another audience or signed with an unknown key. */
    static DecodedJWT verify(Keyring keys, String token, String audience) {
        if (token == null) {
            return null;
        }
        try {
            byte[] key = keys.keyFor(JWT.decode(token).getKeyId());
            if (key == null) {
                return null;
            }
            return JWT.require(Algorithm.HMAC256(key))
                    .withIssuer(ISSUER)
                    .withAudience(audience)
                    .withClaimPresence("exp")
                    .withClaimPresence("iat")
                    .acceptLeeway(LEEWAY_SECONDS)
                    .build()
                    .verify(token);
        } catch (JWTVerificationException e) {
            return null;
        }
    }
}

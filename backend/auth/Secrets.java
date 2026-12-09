/**
 * Secrets.java
 *
 * The master secret shared by the naming server and the storage servers comes
 * from the DFS_SECRET environment variable (at least 16 characters).
 *
 * Rotation: set DFS_SECRET to the new secret and DFS_SECRET_PREVIOUS to the
 * old one (several, comma-separated, are allowed) on every server. Tokens
 * signed with a previous secret keep working until it is removed again, which
 * should be after the longest token lifetime (--token-ttl, 12 h by default).
 */
package auth;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

public final class Secrets {
    public static final String ENV = "DFS_SECRET";
    public static final String ENV_PREVIOUS = "DFS_SECRET_PREVIOUS";
    private static final int MIN_LENGTH = 16;

    private Secrets() {
    }

    /**
     * @return the secret, or null if DFS_SECRET is not set.
     * @throws IllegalStateException if it is set but too short.
     */
    public static byte[] fromEnv() {
        String env = System.getenv(ENV);
        if (env == null || env.isEmpty()) {
            return null;
        }
        return check(ENV, env);
    }

    /**
     * @return the retired secrets still accepted for verification (possibly empty).
     * @throws IllegalStateException if one of them is too short.
     */
    public static List<byte[]> previousFromEnv() {
        List<byte[]> out = new ArrayList<>();
        String env = System.getenv(ENV_PREVIOUS);
        if (env != null) {
            for (String part : env.split(",")) {
                if (!part.isBlank()) {
                    out.add(check(ENV_PREVIOUS, part.trim()));
                }
            }
        }
        return out;
    }

    /** @return the keyring for one kind of token, or null if DFS_SECRET is not set. */
    public static Keyring keyringFromEnv(String label) {
        byte[] current = fromEnv();
        return current == null ? null : new Keyring(label, current, previousFromEnv());
    }

    private static byte[] check(String name, String value) {
        if (value.length() < MIN_LENGTH) {
            throw new IllegalStateException(name + " is shorter than " + MIN_LENGTH + " characters.");
        }
        return value.getBytes(StandardCharsets.UTF_8);
    }
}

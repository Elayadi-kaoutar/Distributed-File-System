
package auth;

import de.mkammerer.argon2.Argon2;
import de.mkammerer.argon2.Argon2Factory;

public final class PasswordHasher {

    private static final int ITERATIONS = 2;
    private static final int MEMORY = 19456; // KiB = 19 MiB
    private static final int PARALLELISM = 1;

    private static final Argon2 ARGON2 =
            Argon2Factory.create(Argon2Factory.Argon2Types.ARGON2id);

    private PasswordHasher() {}

    public static String hash(char[] password) {
        try {
            return ARGON2.hash(
                    ITERATIONS,
                    MEMORY,
                    PARALLELISM,
                    password
            );
        } finally {
            ARGON2.wipeArray(password);
        }
    }

    public static boolean verify(char[] password, String storedHash) {
        try {
            if (storedHash == null) {
                return false;
            }

            return ARGON2.verify(storedHash, password);

        } catch (IllegalArgumentException e) {
            return false;
        } finally {
            ARGON2.wipeArray(password);
        }
    }
}

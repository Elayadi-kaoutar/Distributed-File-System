/**
 * UserStore.java
 *
 * Accounts of the naming server: username -> stored password hash (see
 * {@link PasswordHasher}) and token version. Passwords are never kept.
 * Accounts live in memory and, when a file is given, are persisted to it as
 * JSON (written atomically, owner-only permissions where supported).
 *
 * The token version is what makes revocation possible: every user token
 * carries the version it was issued under, and {@link #revokeTokens} raises
 * it, which invalidates all tokens issued before.
 */
package auth;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

public final class UserStore {
    private static final Gson GSON = new Gson();
    private static final SecureRandom RANDOM = new SecureRandom();

    /** Password hash and token version of one account (immutable: replaced, never edited). */
    private static final class Account {
        final String password;
        final int ver;

        Account(String password, int ver) {
            this.password = password;
            this.ver = ver;
        }
    }

    private final Map<String, Account> users = new ConcurrentHashMap<>();
    private final Path file; // may be null: memory only
    /** Verified against when the user does not exist, so timing does not reveal it. */
    private final String decoy;

    public UserStore(Path file) throws IOException {
        this.file = file;
        this.decoy = PasswordHasher.hash(randomPassword());
        if (file != null && Files.exists(file)) {
            load(Files.readString(file, StandardCharsets.UTF_8));
        }
    }

    public boolean exists(String username) {
        return users.containsKey(username);
    }

    /** @return the version tokens must carry to be accepted for this user, or -1 if there is no such user. */
    public int tokenVersion(String username) {
        Account account = users.get(username);
        return account == null ? -1 : account.ver;
    }

    /**
     * Invalidates every token issued so far for this user (logout).
     *
     * @return the new token version, or -1 if there is no such user.
     */
    public synchronized int revokeTokens(String username) throws IOException {
        Account before = users.get(username);
        if (before == null) {
            return -1;
        }
        Account after = new Account(before.password, before.ver + 1);
        users.put(username, after);
        try {
            persist();
        } catch (IOException e) {
            users.put(username, before);
            throw e;
        }
        return after.ver;
    }

    /**
     * Creates an account. The password array is wiped.
     *
     * @return false if the username is already taken.
     */
    public boolean add(String username, char[] password) throws IOException {
        if (users.containsKey(username)) {
            wipe(password);
            return false;
        }
        String stored = PasswordHasher.hash(password); // slow, done outside the lock
        synchronized (this) {
            if (users.putIfAbsent(username, new Account(stored, 0)) != null) {
                return false;
            }
            try {
                persist();
            } catch (IOException e) {
                users.remove(username);
                throw e;
            }
            return true;
        }
    }

    /** Checks a password. Takes the same time whether or not the user exists. */
    public boolean verify(String username, char[] password) {
        Account account = users.get(username);
        boolean same = PasswordHasher.verify(password, account != null ? account.password : decoy);
        return account != null && same;
    }

    // ---------------------------------------------------------------------

    /**
     * Reads the accounts file. Current format: {"name": {"password": "<hash>", "ver": n}}.
     * Two earlier formats are converted: {"name": "<hash>"} and
     * {"name": {salt, hash, iterations}}.
     */
    private void load(String json) {
        JsonElement root = JsonParser.parseString(json);
        if (!root.isJsonObject()) {
            return;
        }
        for (Map.Entry<String, JsonElement> entry : root.getAsJsonObject().entrySet()) {
            JsonElement value = entry.getValue();
            if (value.isJsonPrimitive()) {
                users.put(entry.getKey(), new Account(value.getAsString(), 0));
            } else if (value.isJsonObject()) {
                JsonObject object = value.getAsJsonObject();
                if (object.has("password")) {
                    int ver = object.has("ver") ? object.get("ver").getAsInt() : 0;
                    users.put(entry.getKey(), new Account(object.get("password").getAsString(), ver));
                } else if (object.has("iterations") && object.has("salt") && object.has("hash")) {
                    users.put(entry.getKey(), new Account(object.get("iterations").getAsInt() + "$"
                            + object.get("salt").getAsString() + "$" + object.get("hash").getAsString(), 0));
                }
            }
        }
    }

    private void persist() throws IOException {
        if (file == null) {
            return;
        }
        Path dir = file.toAbsolutePath().getParent();
        Path tmp = Files.createTempFile(dir, "users", ".tmp");
        try {
            try {
                Files.setPosixFilePermissions(tmp, PosixFilePermissions.fromString("rw-------"));
            } catch (UnsupportedOperationException ignored) {
                // not a POSIX file system (Windows)
            }
            Files.writeString(tmp, GSON.toJson(new TreeMap<>(users)), StandardCharsets.UTF_8);
            Files.move(tmp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    private static char[] randomPassword() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes).toCharArray();
    }

    private static void wipe(char[] password) {
        java.util.Arrays.fill(password, '\0');
    }
}

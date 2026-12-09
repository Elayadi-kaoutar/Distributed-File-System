/**
 * Keyring.java
 *
 * The signing keys of one kind of token (user tokens, storage tokens).
 * Every key is derived from a master secret and a purpose label, so one
 * secret can serve several uses without a token of one kind being valid for
 * another. The "kid" of a key is computed from the key itself, so the naming
 * server and every storage server agree on it with no extra configuration.
 *
 * Rotation: new tokens are signed with the current key; tokens signed with a
 * previous key are still accepted until that secret is removed from the
 * configuration (DFS_SECRET_PREVIOUS).
 */
package auth;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static java.nio.charset.StandardCharsets.UTF_8;

public final class Keyring {
    private final String activeKid;
    private final Map<String, byte[]> keys = new LinkedHashMap<>();

    public Keyring(String label, byte[] current, List<byte[]> previous) {
        byte[] activeKey = derive(current, label);
        this.activeKid = kidOf(activeKey);
        keys.put(activeKid, activeKey);
        if (previous != null) {
            for (byte[] secret : previous) {
                byte[] key = derive(secret, label);
                keys.putIfAbsent(kidOf(key), key);
            }
        }
    }

    /** Id written in the "kid" header of every token signed now. */
    public String activeKid() {
        return activeKid;
    }

    public byte[] activeKey() {
        return keys.get(activeKid);
    }

    /** @return the key with this id, or null if it is unknown (never configured, or rotated out). */
    public byte[] keyFor(String kid) {
        return kid == null ? null : keys.get(kid);
    }

    private static byte[] derive(byte[] master, String label) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(master, "HmacSHA256"));
            return mac.doFinal(label.getBytes(UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e); // HmacSHA256 is mandatory in every JDK
        }
    }

    private static String kidOf(byte[] key) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(key);
            return HexFormat.of().formatHex(digest, 0, 6);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}

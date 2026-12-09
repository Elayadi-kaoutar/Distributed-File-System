/**
 * LoginThrottle.java
 *
 * Slows down password guessing. After {@link #FREE_ATTEMPTS} consecutive
 * failures for a key (username + client address), further attempts are
 * refused for a delay that doubles with every extra failure, up to a cap.
 * A success clears the key. In memory only, and bounded in size.
 */
package auth;

import java.util.concurrent.ConcurrentHashMap;

public final class LoginThrottle {
    static final int FREE_ATTEMPTS = 5;
    private static final long BASE_DELAY_SECONDS = 30;
    private static final long MAX_DELAY_SECONDS = 15 * 60;
    private static final int MAX_ENTRIES = 10_000;

    private static final class Entry {
        int failures;
        long lockedUntil; // epoch seconds
    }

    private final ConcurrentHashMap<String, Entry> entries = new ConcurrentHashMap<>();

    /** @return seconds the caller must wait before trying again, 0 if it may try now. */
    public long retryAfter(String key) {
        Entry entry = entries.get(key);
        if (entry == null) {
            return 0;
        }
        synchronized (entry) {
            return Math.max(0, entry.lockedUntil - now());
        }
    }

    public void failure(String key) {
        if (entries.size() > MAX_ENTRIES) {
            long now = now();
            entries.entrySet().removeIf(e -> e.getValue().lockedUntil <= now);
        }
        Entry entry = entries.computeIfAbsent(key, k -> new Entry());
        synchronized (entry) {
            entry.failures++;
            if (entry.failures >= FREE_ATTEMPTS) {
                long delay = BASE_DELAY_SECONDS << Math.min(entry.failures - FREE_ATTEMPTS, 10);
                entry.lockedUntil = now() + Math.min(delay, MAX_DELAY_SECONDS);
            }
        }
    }

    public void success(String key) {
        entries.remove(key);
    }

    private static long now() {
        return System.currentTimeMillis() / 1000;
    }
}

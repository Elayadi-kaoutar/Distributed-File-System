package test;

import auth.Keyring;
import auth.StorageTokens;
import auth.TokenService;

import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/**
 * Tests of the JWT layer: token checks, key rotation and revocation (logout).
 * Run with:  java -cp ".:gson-2.8.6.jar:lib/*" test.AuthTokenTests
 * Part 1 calls the classes directly; part 2 starts real naming servers
 * (own JVMs, so DFS_SECRET can be set) and talks to them over HTTP.
 */
public class AuthTokenTests {
    private static final byte[] SECRET_A = "secret-A-at-least-16-chars".getBytes(StandardCharsets.UTF_8);
    private static final byte[] SECRET_B = "secret-B-at-least-16-chars".getBytes(StandardCharsets.UTF_8);
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        System.out.println((ok ? "  ok    " : "  FAIL  ") + name);
        if (!ok) failures++;
    }

    public static void main(String[] args) throws Exception {
        unitTests();
        endToEnd();
        System.out.println(failures == 0 ? "\nAll auth token tests passed." : "\n" + failures + " FAILED.");
        System.exit(failures == 0 ? 0 : 1);
    }

    // ---------------------------------------------------------------- part 1

    private static void unitTests() {
        System.out.println("Token classes");
        Keyring a = new Keyring(TokenService.KEY_LABEL, SECRET_A, List.of());
        TokenService users = new TokenService(a, 3600);
        TokenService.Issued issued = users.issue("alice", 3);
        TokenService.Claims claims = users.verify(issued.token);
        check("a fresh token verifies and carries sub, version and expiry",
                claims != null && claims.sub.equals("alice") && claims.ver == 3 && claims.exp == issued.expiresAt);
        check("the token is a three-part JWT", issued.token.split("\\.").length == 3);
        check("header says HS256, typ JWT and names the key", header(issued.token).contains("\"alg\":\"HS256\"")
                && header(issued.token).contains("\"typ\":\"JWT\"")
                && header(issued.token).contains("\"kid\":\"" + a.activeKid() + "\""));

        String[] p = issued.token.split("\\.");
        String forgedBody = enc("{\"sub\":\"bob\",\"ver\":3,\"iss\":\"dfs-naming\",\"aud\":\"dfs-user\","
                + "\"iat\":" + (System.currentTimeMillis() / 1000) + ",\"exp\":" + (System.currentTimeMillis() / 1000 + 3600) + "}");
        check("a token with a changed payload is rejected", users.verify(p[0] + "." + forgedBody + "." + p[2]) == null);
        String none = enc("{\"alg\":\"none\",\"typ\":\"JWT\",\"kid\":\"" + a.activeKid() + "\"}") + "." + forgedBody + ".";
        check("an unsigned (alg=none) token is rejected", users.verify(none) == null);
        check("garbage and null are rejected", users.verify("abc") == null && users.verify("a.b.c") == null && users.verify(null) == null);
        check("an expired token is rejected", new TokenService(a, -60).verify(new TokenService(a, -60).issue("alice", 0).token) == null);

        StorageTokens storage = new StorageTokens(new Keyring(StorageTokens.KEY_LABEL, SECRET_A, List.of()));
        String st = storage.issue("/users/alice/f.txt");
        check("a storage token is valid for its own path", storage.verify(st, "/users/alice/f.txt"));
        check("...and for no other path", !storage.verify(st, "/users/alice/g.txt") && !storage.verify(st, null));
        check("a user token is not a storage token", !storage.verify(issued.token, "/users/alice/f.txt"));
        check("a storage token is not a user token", users.verify(st) == null);

        System.out.println("Key rotation");
        Keyring rotated = new Keyring(TokenService.KEY_LABEL, SECRET_B, List.of(SECRET_A));
        Keyring retired = new Keyring(TokenService.KEY_LABEL, SECRET_B, List.of());
        check("kids differ between secrets", !a.activeKid().equals(rotated.activeKid()));
        check("new secret + previous: tokens signed with the old secret still verify",
                new TokenService(rotated, 3600).verify(issued.token) != null);
        check("new tokens are signed with the new key", header(new TokenService(rotated, 3600).issue("alice", 0).token)
                .contains(rotated.activeKid()));
        check("once the old secret is dropped, its tokens are rejected", new TokenService(retired, 3600).verify(issued.token) == null);
        check("tokens of the new secret do not verify with the old one only",
                users.verify(new TokenService(retired, 3600).issue("alice", 0).token) == null);
    }

    // ---------------------------------------------------------------- part 2

    private static void endToEnd() throws Exception {
        System.out.println("Naming server over HTTP");
        Path dir = Files.createTempDirectory("dfs-auth-test");
        Path users = dir.resolve("users.json");
        int servicePort = 18480, registrationPort = 18490;
        HttpClient http = HttpClient.newHttpClient();

        String t1;
        Process server = start(servicePort, registrationPort, users, "secret-A-at-least-16-chars", null);
        try {
            String url = "http://localhost:" + servicePort;
            check("a request without a token is refused", post(http, url + "/list", null, "{\"path\":\"/\"}").status == 401);
            Reply reg = post(http, url + "/auth/register", null, "{\"username\":\"alice\",\"password\":\"correct horse\"}");
            check("register answers 201 with a token", reg.status == 201 && reg.token() != null);
            t1 = reg.token();
            check("/auth/me accepts the token", post(http, url + "/auth/me", t1, "{}").status == 200);
            check("a path outside /users/alice is refused (403)", post(http, url + "/is_directory", t1, "{\"path\":\"/users/bob\"}").status == 403);

            check("logout answers 200", post(http, url + "/auth/logout", t1, "{}").status == 200);
            check("the token is dead after logout", post(http, url + "/auth/me", t1, "{}").status == 401);
            String t2 = post(http, url + "/auth/login", null, "{\"username\":\"alice\",\"password\":\"correct horse\"}").token();
            check("a new login gives a working token", t2 != null && post(http, url + "/auth/me", t2, "{}").status == 200);
            check("...and the old token stays dead", post(http, url + "/auth/me", t1, "{}").status == 401);
            check("logout without a token is refused", post(http, url + "/auth/logout", null, "{}").status == 401);
        } finally {
            stop(server);
        }

        // restart: revocation must survive (it is stored in users.json)
        server = start(servicePort, registrationPort, users, "secret-A-at-least-16-chars", null);
        String t3;
        try {
            String url = "http://localhost:" + servicePort;
            check("after a restart the revoked token is still dead", post(http, url + "/auth/me", t1, "{}").status == 401);
            t3 = post(http, url + "/auth/login", null, "{\"username\":\"alice\",\"password\":\"correct horse\"}").token();
            check("after a restart a new login works", post(http, url + "/auth/me", t3, "{}").status == 200);
        } finally {
            stop(server);
        }

        // rotation: new secret, old one kept as previous
        server = start(servicePort, registrationPort, users, "secret-B-at-least-16-chars", "secret-A-at-least-16-chars");
        try {
            String url = "http://localhost:" + servicePort;
            check("rotation: a token signed with the previous secret still works", post(http, url + "/auth/me", t3, "{}").status == 200);
            String t4 = post(http, url + "/auth/login", null, "{\"username\":\"alice\",\"password\":\"correct horse\"}").token();
            check("rotation: new logins are signed with the new key", !header(t4).equals(header(t3)));
        } finally {
            stop(server);
        }

        // old secret removed
        server = start(servicePort, registrationPort, users, "secret-B-at-least-16-chars", null);
        try {
            String url = "http://localhost:" + servicePort;
            check("after rotation ends, tokens of the old secret are refused", post(http, url + "/auth/me", t3, "{}").status == 401);
        } finally {
            stop(server);
        }
        deleteQuietly(dir);
    }

    // --------------------------------------------------------------- helpers

    private static Process start(int servicePort, int registrationPort, Path usersFile, String secret, String previous) throws Exception {
        String java = ProcessHandle.current().info().command().orElse("java");
        ProcessBuilder pb = new ProcessBuilder(java, "-cp", System.getProperty("java.class.path"), "naming.NamingServer",
                Integer.toString(servicePort), Integer.toString(registrationPort), "--users-file=" + usersFile);
        pb.environment().put("DFS_SECRET", secret);
        if (previous != null) pb.environment().put("DFS_SECRET_PREVIOUS", previous);
        else pb.environment().remove("DFS_SECRET_PREVIOUS");
        pb.redirectErrorStream(true);
        pb.redirectOutput(ProcessBuilder.Redirect.DISCARD);
        Process process = pb.start();
        for (int i = 0; i < 100; i++) {
            try (Socket s = new Socket("localhost", servicePort)) {
                return process;
            } catch (Exception e) {
                Thread.sleep(100);
            }
        }
        process.destroyForcibly();
        throw new IllegalStateException("naming server did not start");
    }

    private static void stop(Process p) throws InterruptedException {
        p.destroy();
        p.waitFor();
    }

    private record Reply(int status, String body) {
        String token() {
            int i = body.indexOf("\"token\":\"");
            if (i < 0) return null;
            int from = i + 9;
            return body.substring(from, body.indexOf('"', from));
        }
    }

    private static Reply post(HttpClient http, String url, String bearer, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json));
        if (bearer != null) b.header("Authorization", "Bearer " + bearer);
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Reply(r.statusCode(), r.body());
    }

    private static String header(String token) {
        return new String(Base64.getUrlDecoder().decode(token.split("\\.")[0]), StandardCharsets.UTF_8);
    }

    private static String enc(String s) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }

    private static void deleteQuietly(Path dir) {
        try (var walk = Files.walk(dir)) {
            walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
        } catch (Exception ignored) {
        }
    }
}

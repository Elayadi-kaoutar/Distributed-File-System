/**
 * Remote.java
 *
 * Minimal HTTP/JSON client used by the storage server to talk to another
 * server (the naming server for /register, another storage server for copy).
 */
package common;

import com.google.gson.Gson;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

public final class Remote {
    private static final HttpClient CLIENT = HttpClient.newHttpClient();
    private static final Gson GSON = new Gson();

    private Remote() {
    }

    /**
     * Sends a POST with the body serialized as JSON.
     *
     * @throws IOException if the server cannot be reached or the call is interrupted.
     */
    public static HttpResponse<String> post(String ip, int port, String endpoint, Object body)
            throws IOException {
        return post(ip, port, endpoint, body, null);
    }

    /** Same, with an "Authorization: Bearer" header when bearer is not null. */
    public static HttpResponse<String> post(String ip, int port, String endpoint, Object body,
                                            String bearer) throws IOException {
        HttpRequest.Builder builder = HttpRequest.newBuilder()
                .uri(URI.create("http://" + ip + ":" + port + endpoint))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(GSON.toJson(body)));
        if (bearer != null) {
            builder.header("Authorization", "Bearer " + bearer);
        }
        HttpRequest request = builder.build();
        try {
            return CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted while calling " + endpoint, e);
        }
    }
}

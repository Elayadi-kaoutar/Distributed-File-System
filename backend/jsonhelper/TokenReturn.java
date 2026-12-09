package jsonhelper;

public class TokenReturn {
    public String token;
    public String username;
    public String root;
    public long expires_at;

    public TokenReturn(String token, String username, String root, long expires_at) {
        this.token = token;
        this.username = username;
        this.root = root;
        this.expires_at = expires_at;
    }
}

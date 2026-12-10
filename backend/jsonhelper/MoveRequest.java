package jsonhelper;

public class MoveRequest {
    public String path;
    public String new_path;
    public MoveRequest(String path, String newPath) { this.path = path; this.new_path = newPath; }
}

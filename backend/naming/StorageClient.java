package naming;


import com.google.gson.Gson;
import com.google.gson.JsonSyntaxException;
import common.Remote;
import jsonhelper.BooleanReturn;
import jsonhelper.CopyRequest;
import jsonhelper.PathRequest;

import java.io.IOException;
import java.net.http.HttpResponse;


public class StorageClient {
    private static final Gson GSON = new Gson();
    public static boolean create(StorageInfo storage, String path) {
        return sendCommand(storage ,"/storage_create",new PathRequest(path));
    }
    public static boolean delete(StorageInfo storage, String path) {
        return sendCommand(storage ,"/storage_delete",new PathRequest(path));
    }
    public static boolean move(StorageInfo storage, String from, String to) {
        return sendCommand(storage, "/storage_move", new jsonhelper.MoveRequest(from, to));
    }
    public static boolean copy(StorageInfo target, StorageInfo source, String path) {
        CopyRequest request =
                new CopyRequest(path, source.getIp(), source.getClientPort());
        return sendCommand(target, "/storage_copy", request);
    }
    private static boolean sendCommand(StorageInfo storage, String endpoint, Object body) {
        try {
            HttpResponse<String> response =
                    Remote.post(storage.getIp(), storage.getCommandPort(), endpoint, body);
            if (response.statusCode() != 200) {
                return false;
            }
            BooleanReturn result = GSON.fromJson(response.body(), BooleanReturn.class);
            return result != null && result.success;
        } catch (IOException | JsonSyntaxException e) {
            return false;
        }
    }
}


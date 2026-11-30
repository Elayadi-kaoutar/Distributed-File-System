/**
 * PathUtil.java
 *
 * Helpers shared by the naming and storage servers to validate distributed
 * paths, split them into components and map them to local files.
 */
package commun;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

public final class PathUtil {
    private PathUtil() {
    }

    /**
     * Splits a path into its components, dropping empty ones, so "/" gives an
     * empty list and "//a///b" gives ["a", "b"].
     *
     * @return the components, or null if the path is invalid: it must start
     *         with '/', contain no ':' and have no ".." component.
     */
    public static List<String> split(String path) {
        if (path == null || !path.startsWith("/") || path.contains(":")) {
            return null;
        }
        List<String> parts = new ArrayList<>();
        for (String part : path.split("/")) {
            if (part.equals("..")) {
                return null;
            }
            if (!part.isEmpty()) {
                parts.add(part);
            }
        }
        return parts;
    }

    /** Tells whether the path is a valid distributed path. */
    public static boolean isValid(String path) {
        return split(path) != null;
    }

    /**
     * Converts a distributed path to the matching local file. "/" is the root
     * directory itself.
     *
     * @throws IllegalArgumentException if the path is invalid or resolves
     *                                  outside the root directory.
     */
    public static File toLocalFile(File root, String path) {
        List<String> parts = split(path);
        if (parts == null) {
            throw new IllegalArgumentException(path + " is not a valid path");
        }
        File result = root;
        for (String part : parts) {
            result = new File(result, part);
        }
        if (parts.isEmpty()) {
            return root;
        }
        try {
            String rootPath = root.getCanonicalPath();
            String resultPath = result.getCanonicalPath();
            if (!resultPath.startsWith(rootPath + File.separator)) {
                throw new IllegalArgumentException(path + " escapes the root directory");
            }
        } catch (IOException e) {
            throw new IllegalArgumentException("Cannot resolve path: " + path);
        }
        return result;
    }
}
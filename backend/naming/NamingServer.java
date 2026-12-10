package naming;

import auth.Secrets;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import common.HttpUtil;
import jsonhelper.FilesReturn;
import jsonhelper.RegisterRequest;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.Executors;

public class NamingServer {
    private final HttpServer serviceServer;
    private final HttpServer registryServer;
    private final  FileTree tree;
    private final AuthService auth; // null only when started with --no-auth (conformance tests)

    NamingServer(int servicePort,int registerationPort)throws IOException {
        this(servicePort, registerationPort, null);
    }

    NamingServer(int servicePort,int registerationPort, AuthService.Options authOptions)throws IOException {
        serviceServer = HttpServer.create(new InetSocketAddress(servicePort), 0);
        registryServer = HttpServer.create(new InetSocketAddress(registerationPort), 0);
        this.serviceServer.setExecutor(Executors.newCachedThreadPool());
        this.registryServer.setExecutor(Executors.newCachedThreadPool());
        this.tree = new FileTree();
        this.auth = authOptions == null ? null : new AuthService(tree, authOptions);
        registerHandlers();
    }
    private void registerHandlers(){
        ServiceHandlers service = new ServiceHandlers(tree, auth);
        if (auth != null) {
            serviceServer.createContext("/auth/register", auth.register());
            serviceServer.createContext("/auth/login", auth.login());
            serviceServer.createContext("/auth/me", auth.me());
            serviceServer.createContext("/auth/logout", auth.logout());
        }
        registryServer.createContext("/register", register());
        serviceServer.createContext("/is_valid_path", service.isValidPath());
        serviceServer.createContext("/getstorage", service.getStorage());
        serviceServer.createContext("/is_directory", service.isDirectory());
        serviceServer.createContext("/list", service.list());
        serviceServer.createContext("/create_directory", service.createDirectory());
        serviceServer.createContext("/create_file", service.createFile());
        serviceServer.createContext("/delete", service.delete());
        serviceServer.createContext("/storages", service.storages());
        serviceServer.createContext("/rename", service.rename());
        serviceServer.createContext("/unlock",service.unlock());
        serviceServer.createContext("/lock",service.lock());
    }



    private HttpHandler register() {
        return (HttpExchange exchange) -> {
            try {
                if (!HttpUtil.requirePost(exchange)) {
                    return;
                }
                RegisterRequest req = HttpUtil.readJson(exchange, RegisterRequest.class);
                if (req == null || req.storage_ip == null || req.storage_ip.isBlank()
                        || req.client_port <= 0 || req.command_port <= 0 || req.files == null) {
                    HttpUtil.sendBadRequest(exchange);
                    return;
                }
                StorageInfo server = new StorageInfo(req.storage_ip, req.client_port,
                        req.command_port);
                try {
                    List<String> duplicates = tree.register(server, req.files);
                    HttpUtil.sendJson(exchange, 200,
                            new FilesReturn(duplicates.toArray(new String[0])));
                } catch (IllegalStateException e) {
                    HttpUtil.sendError(exchange, 409, "IllegalStateException", e.getMessage());
                }
            } catch (Exception e) {
                try {
                    HttpUtil.sendError(exchange, 500, "IOException", String.valueOf(e));
                } catch (Exception ignored) {
                    // response already started, nothing more to do
                }
            } finally {
                exchange.close();
            }
        };
    }
    public void start(){
        serviceServer.start();
        registryServer.start();
    }


    public static void main(String args[]) throws Exception  {
        List<Integer> ports = new java.util.ArrayList<>();
        boolean authOn = true; // authentication is always on, except with --no-auth
        Path usersFile = Path.of("users.json");
        long tokenTtl = 12 * 3600;
        try {
            for (String arg : args) {
                if (arg.equals("--no-auth")) {
                    authOn = false; // for the course conformance tests only: they send no tokens
                } else if (arg.equals("--auth")) {
                    authOn = true; // kept for old scripts: authentication is the default now
                } else if (arg.startsWith("--users-file=")) {
                    usersFile = Path.of(arg.substring("--users-file=".length()));
                } else if (arg.startsWith("--token-ttl=")) {
                    tokenTtl = Long.parseLong(arg.substring("--token-ttl=".length()));
                } else {
                    ports.add(Integer.parseInt(arg));
                }
            }
        } catch (NumberFormatException e) {
            ports.clear();
        }
        if (ports.size() != 2 || tokenTtl <= 0) {
            System.err.println("Usage: NamingServer <service-port> <registration-port>"
                    + " [--no-auth] [--users-file=users.json] [--token-ttl=seconds]");
            System.exit(1);
        }

        AuthService.Options options = null;
        if (authOn) {
            options = new AuthService.Options();
            options.usersFile = usersFile;
            options.tokenTtlSeconds = tokenTtl;
            options.secret = loadSecret();
            try {
                options.previousSecrets = Secrets.previousFromEnv();
            } catch (IllegalStateException e) {
                System.err.println(e.getMessage() + " Refusing to start.");
                System.exit(1);
            }
        }
        NamingServer server = new NamingServer(ports.get(0), ports.get(1), options);
        server.start();
        System.out.println("Naming server listening on " + ports.get(0) + " and " + ports.get(1)
                + (authOn ? " (authentication on)" : " (NO AUTHENTICATION: --no-auth, tests only)"));
    }

    /**
     * The master secret comes from the DFS_SECRET environment variable. It is
     * mandatory unless --no-auth is given: a random per-run secret would make every storage
     * server refuse the storage tokens (or, with no secret on the storage
     * side, skip the check altogether), so the server refuses to start.
     */
    private static byte[] loadSecret() {
        try {
            byte[] secret = Secrets.fromEnv();
            if (secret != null) {
                return secret;
            }
        } catch (IllegalStateException e) {
            System.err.println(e.getMessage() + " Refusing to start.");
            System.exit(1);
        }
        System.err.println("DFS_SECRET is not set. Set the same DFS_SECRET (16+ characters)"
                + " for the naming server and every storage server. Refusing to start.");
        System.exit(1);
        return null; // unreachable
    }



}

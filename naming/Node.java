package naming;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

public class Node {
    public final String name;
    public final boolean directory;
    /** Storage servers hosting a copy of the file; read and changed by several threads. */
    public final CopyOnWriteArrayList<StorageInfo> storages = new CopyOnWriteArrayList<>();
    public final FairLock lock = new FairLock();
    /** Shared locks taken since the last replication; guarded by this node's monitor. */
    public int readCount = 0;
    /** True while a replication of this file is running; guarded by this node's monitor. */
    public boolean replicating = false;
    public final Node parent ;
    public final ConcurrentHashMap<String,Node> children = new ConcurrentHashMap<>();

    public Node(String name, Boolean directory, Node parent) {
        this.name = name;
        this.directory = directory;
        this.parent = parent;
    }
    public  static Node root(){
        return new Node("" , true,null);}
    public static Node directory(String name, Node parent) {
        return new Node(name, true, parent);
    }

    public static Node file(String name, Node parent, StorageInfo server) {
        Node node = new Node(name, false, parent);
        node.storages.add(server);
        return node;
    }
    public void addStorage(StorageInfo storage){
        storages.addIfAbsent(storage) ;
    }
    public String getPath(){
        if(parent==null) return "/";
        return parent.getPath()+"/"+name;
    }

}
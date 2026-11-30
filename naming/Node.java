package naming;

import storage.StorageServer;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Node {
    public final String name;
    public final Boolean directory;
    public final List<StorageInfo>storages = new ArrayList<>();
    public final FairLock lock = new FairLock();
    public final Node parent ;
    public final HashMap<String,Node> children = new HashMap<>();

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
    public String getPath(){
        if(parent==null) return "/";
        return parent.getPath()+"/"+name;
    }

}


/**
 * FairLock.java
 *
 * Lock of one file or directory of the tree: shared (reading) or exclusive
 * (writing) access, granted in first-come, first-served order.
 *
 * LOCK SEMANTICS
 *  - Any number of clients may hold the lock for shared access together.
 *  - A client holding it for exclusive access is alone: nobody else holds it,
 *    in either mode.
 *
 * FAIRNESS
 *  Every request enters a FIFO queue and leaves it only when it is granted.
 *  A shared request is granted when no exclusive access is held and no
 *  exclusive request is queued before it. So readers arriving behind a waiting
 *  writer wait for that writer, even if the lock is currently shared, and a
 *  steady flow of readers cannot starve a writer. Consecutive shared requests
 *  with no exclusive request between them are granted at the same time. An
 *  exclusive request is granted when it is first in the queue and the lock is
 *  free. Fairness comes from the order of the queue, not from the order in
 *  which threads wake up, so notifyAll() is enough.
 *
 * LOCKING SCHEME AND ORDER OF PATHS (see FileTree.lock)
 *  To lock a path in any mode, a client first locks every object on the way,
 *  from the root down to the parent, for shared access, then the object
 *  itself in the requested mode. Locks are always taken top-down.
 *
 *  Paths are ordered like a depth-first traversal of the tree: components are
 *  compared one by one, in alphabetical order, and a path that is a prefix of
 *  another one (an ancestor) comes first. For example "/" < "/a" < "/a/b" <
 *  "/a/c" < "/b". A client needing several objects at once must lock them
 *  from the least path to the greatest.
 *
 *  Locking one path top-down takes its locks in increasing path order, and a
 *  client taking several paths in increasing order always asks for locks in
 *  this same global order. Two clients can therefore never each hold a lock
 *  the other one waits for, so there is no deadlock. The order is the reason
 *  why an ancestor is always locked before its descendants: the reverse order
 *  (for instance, plain alphabetical order of whole strings, where "/a-b"
 *  would come between "/a" and "/a/b") would break this property.
 *  A client holding a directory exclusively holds its whole subtree
 *  effectively, and must not lock its descendants again.
 */
package naming;
import java.util.LinkedList;
public class FairLock {
   private static final class Ticket{
      final boolean exclusive;
      Ticket(boolean exclusive){
         this.exclusive = exclusive;
      }
   }
   private int readers = 0;
   private boolean writer = false ;
   private LinkedList<Ticket> queue = new LinkedList<>();
   /**
    * Waits for the lock, in order of arrival, then takes it.
    *
    * @param exclusive true for exclusive access, false for shared access.
    * @throws InterruptedException if the thread is interrupted while it waits;
    *                              the lock is then not taken.
    */
   public synchronized void lock(boolean exclusive) throws InterruptedException {
      Ticket ticket = new Ticket(exclusive);
      queue.addLast(ticket);
      try {
         while (!canGrant(ticket)) {
            wait();
         }
      } catch (InterruptedException e) {
         queue.remove(ticket);
         notifyAll();
         throw e;
      }
      queue.remove(ticket);
      if (exclusive) {
         writer = true;
      } else {
         readers++;
      }
      notifyAll();
   }
   /**
    * Releases the lock.
    *
    * @param exclusive the mode in which the lock was taken.
    * @throws IllegalArgumentException if the lock is not held in that mode.
    */
   public synchronized void unlock(boolean exclusive) {
      if(exclusive) {
         if(!writer){
            throw new IllegalArgumentException("not locked for exclusive access.");
         }
         writer = false;
      }else{
         if(readers == 0){
            throw new IllegalArgumentException("not locked for shared access.");
         }
         readers--;
      }
      notifyAll();
   }
   /** Tells whether the lock is currently held for exclusive access. */
   public synchronized boolean isExclusivelyHeld() {
      return writer;
   }
   /** Tells whether the queued request can take the lock now. */
   private boolean canGrant(Ticket ticket){
      if(writer){
         return false;
      }
      if(ticket.exclusive){
         return queue.getFirst() == ticket && readers == 0;
      }
      for (Ticket waiting : queue) {
         if (waiting == ticket) {
            return true;
         }
         if (waiting.exclusive) {
            return false; // an exclusive request arrived first
         }
      }
      return false; // unreachable: the ticket is in the queue
   }


}
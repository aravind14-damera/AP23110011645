# Campus Notification System Design

## Stage 1: REST API Design
The notification platform supports real-time updates for students (Placements, Events, Results).

### Core Actions & Endpoints
1.  **Get Notifications**: `GET /notifications`
    *   **Description**: Fetch unread/all notifications for the logged-in student.
    *   **Headers**: `Authorization: Bearer <token>`
2.  **Mark as Read**: `POST /notifications/:id/read`
    *   **Description**: Update notification status to read.
3.  **Broadcast Notification (Admin)**: `POST /notifications/broadcast`
    *   **Description**: Send a notification to a specific group or all students.

### JSON Schema (Notification)
```json
{
  "id": "uuid",
  "studentId": "string",
  "type": "PLACEMENT | EVENT | RESULT",
  "title": "string",
  "message": "string",
  "isRead": "boolean",
  "createdAt": "timestamp",
  "priorityWeight": "number"
}
```

---

## Stage 2: Persistent Storage (DB)
### Choice: PostgreSQL (Relational)
- **Why**: Notifications are structured data. PostgreSQL offers ACID compliance, robust indexing (B-Tree, GIN), and mature support for JSONB if we need semi-structured metadata.
- **Schema**:
    - `students` (id, name, email)
    - `notifications` (id, student_id, type, title, message, is_read, created_at, weight)
- **Scaling Issues**: As volume increases to millions, simple sequential scans will fail. 
- **Solutions**: 
    - **Partitioning**: Partition the `notifications` table by `created_at` (monthly partitions).
    - **Read Replicas**: Offload `GET` requests to replica nodes.

### SQL Queries (Based on Stage 1 APIs)
1. **Create Notification**: 
   `INSERT INTO notifications (id, student_id, type, title, message) VALUES ('uuid', 's123', 'PLACEMENT', 'New Job', '...');`
2. **Fetch Unread**: 
   `SELECT * FROM notifications WHERE student_id = 's123' AND is_read = false;`

---

## Stage 3: Query Optimization
**Slow Query Analysis**:
```sql
SELECT * FROM notifications WHERE studentID = 123 AND isRead = false ORDER BY createdAt DESC;
```
- **Accuracy**: The query is accurate but inefficient for large datasets.
- **Why it's slow**: The DB has to scan 5,000,000 rows to find those matching `studentID` and `isRead`, then sort them by `createdAt`. This is an $O(N)$ operation.
- **Solution**: Create a **Composite Index** on `(studentID, isRead, createdAt DESC)`.
- **Computation Cost**: $O(\log N)$ for reads. Write cost increases slightly as the index must be updated on every `INSERT`.

### Advice Analysis: "Index every column?"
- **Is it effective?** **No.**
- **Why not?** While it might speed up some reads, it significantly slows down `INSERT` and `UPDATE` operations because the DB must update *every* index for every write. It also consumes massive amounts of storage space (sometimes the indexes become larger than the data itself).

### Query: Placement notifications in the last 7 days
```sql
SELECT student_id, title, message 
FROM notifications 
WHERE type = 'Placement' 
AND created_at >= CURRENT_DATE - INTERVAL '7 days';
```

---

## Stage 4: High Load Fetching
**Problem**: Fetching on every page load overwhelms the DB.
**Strategies**:
1.  **Caching**: Use **Redis** to store the count of unread notifications for each student. Only hit the DB when the student opens the notification tray.
2.  **WebSockets**: Instead of polling/fetching, push notifications to the client via Socket.io/WebSockets when they are generated.

### Tradeoffs Analysis
| Strategy | Pros | Cons |
| :--- | :--- | :--- |
| **Caching (Redis)** | Extremely fast reads, reduces DB load significantly. | Cache invalidation is tricky; risk of "Stale Data" (user sees old counts). |
| **WebSockets** | Real-time updates, no manual refreshing needed. | Maintains persistent connections; high memory usage on the server for 50k users. |
| **Batching** | Simple to implement, reduces number of network requests. | Increases perceived latency (notifications arrive in bursts). |

---

## Stage 5: "Notify All" Redesign (50k+ Students)
**Shortcomings of Loop-based logic**:
- **Timeouts**: The HTTP request will time out before 50k emails are sent.
- **Reliability**: If it fails at student 200, the remaining 49,800 get nothing.
- **Blocking**: The main thread is blocked, making the app unresponsive.

**Redesign**:
- **Idempotency**: Track sent status in a separate table to resume if a worker crashes.

### Together vs Separate? (DB + Email)
- **Should they happen together?** **No.**
- **Why?**:
    1. **Reliability**: Email servers (SMTP) are much slower and more prone to failure than Databases. If they are tied together, an email timeout could cause a database rollback, or vice versa.
    2. **User Experience**: The user (HR) shouldn't have to wait 10 minutes for 50,000 emails to send before seeing a "Success" message. 
### Revised Pseudocode (Optimized & Reliable)
```javascript
async function notify_all_redesigned(student_ids, message) {
    // 1. Create a single broadcast record in DB
    const broadcastId = await db.create_broadcast({ message, status: 'PROCESSING' });

    // 2. Offload work to a background queue in chunks (e.g., 500 students per job)
    const chunks = chunkArray(student_ids, 500);
    for (const student_chunk of chunks) {
        await messageQueue.add('process_notifications', {
            broadcastId,
            students: student_chunk,
            message: message
        });
    }

    return { status: "success", message: "Broadcast queued for 50,000 students" };
}

// Background Worker logic
worker.on('process_notifications', async (job) => {
    for (const student_id of job.students) {
        try {
            // Decoupled: One failure doesn't stop the loop
            await db.save_notification(student_id, job.message);
            await push_to_realtime_socket(student_id, job.message);
            await emailService.send(student_id, job.message);
        } catch (err) {
            // Log specific failures for retry later
            await db.log_failure(student_id, job.broadcastId, err.message);
        }
    }
});
```

---

## Stage 6: Priority Inbox Algorithm
Logic to find the top 10 notifications based on:
1. **Weight**: Placement (3) > Result (2) > Event (1).
2. **Recency**: Newer is higher.

---

## Stage 6: Priority Inbox & Real-time Efficiency

### Ranking Approach
The system uses a **lexicographical sort** strategy:
1.  **Primary Key**: Category Weight (mapped values: Placement=3, Result=2, Event=1).
2.  **Secondary Key**: Timestamp (Chronological descending).

This ensures that critical placement alerts are always visible at the top, while newer results take precedence over older ones.

### Efficiency: Maintaining Top 10 in Real-time
**Problem**: Sorting millions of rows every time a new notification arrives is $O(N \log N)$ and expensive.

**Solution**:
1.  **Max-Heap / Priority Queue**: In memory (using Redis Sorted Sets), we maintain a small window of the Top 100 notifications for each user. When a new notification arrives:
    - If its priority score is higher than the lowest in the Top 100, we insert it ($O(\log K)$ where $K=100$) and evicted the lowest.
2.  **Materialized View**: In the database, we can use a materialized view or a "Top-N Cache" table that is updated via database triggers only when high-weight notifications are inserted.
3.  **In-Memory Cache (Redis)**: Store the pre-sorted Top 10 list in Redis. Use `ZADD` with a score calculated as `(Weight * 10^12) + Timestamp`. This allows $O(\log N)$ insertion and $O(1)$ retrieval of the top notifications.


# Backend Project - Campus Hiring Evaluation

This repository contains the backend components for the Campus Hiring Evaluation.

## Structure
- `logging_middleware/`: Shared TypeScript utility for logging to the evaluation server.
- `vehicle_maintenance_scheduler/`: Express API for scheduling vehicle maintenance.
- `notification_app_be/`: Express API for handling user notifications.
- `notification_system_design.md`: Design document for the notification system.

## Setup
1.  **Update Credentials**: Open the `.env` file in the root directory and fill in your `ROLL_NUMBER`, `EMAIL`, `ACCESS_CODE`, `CLIENT_ID`, `CLIENT_SECRET`, and `ACCESS_TOKEN` received during registration.
2.  **Install Dependencies**: Dependencies have already been installed in each folder.
3.  **Build Logging Middleware**:
    ```bash
    cd logging_middleware
    npm run build
    ```

## Running the Applications
To run the applications in development mode (using `nodemon` and `ts-node`):

### Vehicle Maintenance Scheduler
```bash
cd vehicle_maintenance_scheduler
npm run dev
```

### Notification App BE
```bash
cd notification_app_be
npm run dev
```

## API Usage Examples

### Schedule Maintenance
`POST http://localhost:3001/schedule`
```json
{
  "vehicleId": "v123",
  "maintenanceType": "Oil Change",
  "date": "2026-05-10"
}
```

### Send Notification
`POST http://localhost:3002/send-notification`
```json
{
  "userId": "u456",
  "type": "MAINTENANCE_REMINDER",
  "message": "Your vehicle v123 is due for an oil change."
}
```

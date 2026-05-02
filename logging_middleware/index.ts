import axios from 'axios';
import * as dotenv from 'dotenv';
import path from 'path';

// Load .env from the root
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const LOG_API_URL = 'http://20.207.122.201/evaluation-service/logs';

export type LogLevel = 'info' | 'error' | 'warn' | 'debug';

export interface LogEntry {
    level: LogLevel;
    message: string;
    resourceId: string; // e.g., "vehicle-123"
    timestamp?: string;
}

/**
 * Sends a log entry to the Test Server evaluation service.
 * Requires ACCESS_TOKEN to be set in the root .env file.
 */
export async function Log(entry: LogEntry) {
    const accessToken = process.env.ACCESS_TOKEN;
    
    if (!accessToken) {
        console.error('Error: ACCESS_TOKEN not found in environment variables.');
        return;
    }

    const payload = {
        ...entry,
        timestamp: entry.timestamp || new Date().toISOString()
    };

    try {
        const response = await axios.post(LOG_API_URL, payload, {
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.status === 200 || response.status === 201) {
            console.log(`[Log Sent] ${entry.level.toUpperCase()}: ${entry.message}`);
        }
    } catch (error: any) {
        console.error(`[Log Failed] ${error.message}`);
        if (error.response) {
            console.error('Response data:', error.response.data);
        }
    }
}

import axios from 'axios';
import * as dotenv from 'dotenv';

dotenv.config({ path: '../.env' });

export interface Notification {
    id: string;
    Type: string;
    Message: string;
    Timestamp: string;
}

const TYPE_WEIGHTS: Record<string, number> = {
    'Placement': 3,
    'Result': 2,
    'Event': 1
};

/**
 * Stage 6: Priority Inbox Algorithm
 * 
 * Logic to rank notifications based on:
 * 1. Type Weight (Placement > Result > Event)
 * 2. Recency (Newest first)
 */
export function sortPriority(notifications: any[]): any[] {
    return [...notifications].sort((a, b) => {
        // Handle both "Type" and "type" keys
        const typeA = a.Type || a.type;
        const typeB = b.Type || b.type;
        
        const weightA = TYPE_WEIGHTS[typeA] || 0;
        const weightB = TYPE_WEIGHTS[typeB] || 0;

        if (weightA !== weightB) {
            return weightB - weightA;
        }

        // Handle both "Timestamp" and "timestamp" keys
        const timeA = new Date(a.Timestamp || a.timestamp).getTime();
        const timeB = new Date(b.Timestamp || b.timestamp).getTime();
        
        return timeB - timeA;
    });
}

/**
 * Fetches notifications from the evaluation API and returns the Top N.
 */
export async function getTopNotifications(n: number = 10) {
    const token = process.env.ACCESS_TOKEN;
    const API_URL = 'http://20.207.122.201/evaluation-service/notifications';

    try {
        const response = await axios.get(API_URL, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const notifications = response.data.notifications;
        const sorted = sortPriority(notifications);
        
        return sorted.slice(0, n);
    } catch (error: any) {
        console.error('Error fetching priority notifications:', error.message);
        throw error;
    }
}

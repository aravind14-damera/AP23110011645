import express from 'express';
import axios from 'axios';
import * as dotenv from 'dotenv';
import { Log } from '../logging_middleware/index';

dotenv.config({ path: '../.env' });

const app = express();
app.use(express.json());

const PORT = 3001;
const BASE_URL = 'http://20.207.122.201/evaluation-service';

/**
 * 0/1 Knapsack Algorithm to maximize impact within mechanic hours
 * @param tasks List of vehicle maintenance tasks with duration and impact
 * @param capacity Available mechanic hours
 */
function solveKnapsack(tasks: any[], capacity: number) {
    const n = tasks.length;
    // dp[i][w] will store the maximum impact that can be attained with a weight limit w using the first i items
    const dp = Array.from({ length: n + 1 }, () => Array(capacity + 1).fill(0));

    for (let i = 1; i <= n; i++) {
        const task = tasks[i - 1];
        const duration = task.duration || task.Duration;
        const impact = task.impact || task.Impact;
        
        for (let w = 0; w <= capacity; w++) {
            if (duration <= w) {
                dp[i][w] = Math.max(dp[i - 1][w], dp[i - 1][w - duration] + impact);
            } else {
                dp[i][w] = dp[i - 1][w];
            }
        }
    }

    // Backtrack to find which tasks were selected to achieve that maximum impact
    const selectedTasks = [];
    let w = capacity;
    for (let i = n; i > 0; i--) {
        if (dp[i][w] !== dp[i - 1][w]) {
            const task = tasks[i - 1];
            selectedTasks.push(task);
            w -= (task.duration || task.Duration);
        }
    }

    return {
        totalImpact: dp[n][capacity],
        tasksSelected: selectedTasks
    };
}

app.get('/', (req, res) => {
    res.send('Vehicle Scheduling Service API');
});

/**
 * Endpoint to trigger the optimization algorithm
 * It fetches depot and vehicle data from the evaluation server and finds the optimal set of tasks.
 */
app.get('/solve', async (req, res) => {
    const token = process.env.ACCESS_TOKEN;
    
    if (!token) {
        return res.status(500).json({ error: 'ACCESS_TOKEN not configured in .env' });
    }

    try {
        await Log({ level: 'info', message: 'Starting optimization task', resourceId: 'scheduler' });

        // 1. Fetch Depot Data (Mechanic Hours)
        const depotRes = await axios.get(`${BASE_URL}/depots`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!depotRes.data.depots || depotRes.data.depots.length === 0) {
            throw new Error('No depot data found in API response');
        }

        const mechanicHours = depotRes.data.depots[0].mechanicHours || depotRes.data.depots[0].MechanicHours;
        
        if (typeof mechanicHours !== 'number') {
            throw new Error(`Invalid mechanicHours received: ${mechanicHours}`);
        }

        console.log(`[Scheduler] Mechanic Hours available: ${mechanicHours}`);

        // 2. Fetch Vehicles/Tasks
        const vehiclesRes = await axios.get(`${BASE_URL}/vehicles`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const tasks = vehiclesRes.data.vehicles;

        if (!Array.isArray(tasks)) {
            throw new Error('Vehicles data is not an array');
        }

        console.log(`[Scheduler] Fetched ${tasks.length} tasks from API`);

        // 3. Solve Optimization (Knapsack)
        const result = solveKnapsack(tasks, mechanicHours);

        // 4. Log the result
        await Log({ 
            level: 'info', 
            message: `Optimization complete. Max Impact Score: ${result.totalImpact}`, 
            resourceId: 'scheduler' 
        });

        res.json({
            mechanicHoursLimit: mechanicHours,
            totalTasksAvailable: tasks.length,
            ...result
        });
    } catch (error: any) {
        console.error(`[Scheduler Error] ${error.message}`);
        await Log({ level: 'error', message: `Optimization failed: ${error.message}`, resourceId: 'scheduler' });
        res.status(500).json({ 
            error: 'Failed to fetch data or solve optimization',
            details: error.response?.data || error.message 
        });
    }
});

app.listen(PORT, () => {
    console.log(`Vehicle Scheduling service running on port ${PORT}`);
});

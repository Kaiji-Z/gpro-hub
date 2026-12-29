import type { CreateTaskInput, TaskItem, TaskList } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

const TASKS_API = 'https://tasks.googleapis.com/tasks/v1';

interface RawTask {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status?: string;
  updated?: string;
}

function mapTask(raw: RawTask, taskListId: string): TaskItem {
  return {
    id: raw.id,
    taskListId,
    title: raw.title ?? '(untitled task)',
    notes: raw.notes,
    due: raw.due,
    completed: raw.status === 'completed',
    updated: raw.updated,
  };
}

export async function listTaskLists(vaultDir: string): Promise<TaskList[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{ items?: TaskList[] }>(`${TASKS_API}/users/@me/lists`, {
    service: 'tasks',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.items ?? [];
}

export async function listTasks(
  vaultDir: string,
  options: { taskListId?: string; showCompleted?: boolean } = {}
): Promise<TaskItem[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const taskListId = options.taskListId ?? '@default';
  const url = new URL(`${TASKS_API}/lists/${encodeURIComponent(taskListId)}/tasks`);
  url.searchParams.set('showCompleted', String(options.showCompleted ?? true));
  url.searchParams.set('maxResults', '50');

  const res = await googleJsonFetch<{ items?: RawTask[] }>(url.toString(), {
    service: 'tasks',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return (res.items ?? []).map((item) => mapTask(item, taskListId));
}

export async function createTask(vaultDir: string, input: CreateTaskInput): Promise<TaskItem> {
  const taskListId = input.taskListId ?? '@default';
  if (input.dryRun) {
    return {
      id: `dryrun-task-${Date.now()}`,
      taskListId,
      title: input.title,
      notes: input.notes,
      due: input.due,
      completed: false,
      updated: new Date().toISOString(),
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawTask>(
    `${TASKS_API}/lists/${encodeURIComponent(taskListId)}/tasks`,
    {
      service: 'tasks',
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: input.title,
        notes: input.notes,
        due: input.due,
      }),
    }
  );
  return mapTask(raw, taskListId);
}

export async function toggleTask(
  vaultDir: string,
  options: { taskId: string; taskListId?: string; completed: boolean; dryRun?: boolean }
): Promise<TaskItem> {
  const taskListId = options.taskListId ?? '@default';
  if (options.dryRun) {
    return {
      id: options.taskId,
      taskListId,
      title: '(dry-run preview)',
      completed: options.completed,
      updated: new Date().toISOString(),
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawTask>(
    `${TASKS_API}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(options.taskId)}`,
    {
      service: 'tasks',
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: options.completed ? 'completed' : 'needsAction',
      }),
    }
  );
  return mapTask(raw, taskListId);
}

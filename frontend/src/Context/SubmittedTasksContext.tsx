
/*
 * Submitted Tasks Context
 *
 * Manages shared state for tasks submitted to Beacons.
 * Allows components throughout the dashboard to access
 * submitted task information and update the task list.
 */

import {
  createContext,
  useContext,
  useState,
} from 'react';

import type { ReactNode } from 'react';

// =========================================
// SUBMITTED TASK TYPES
// Defines the information stored for each
// task submitted to a Beacon.
// =========================================

export interface SubmittedTask {
  taskUid: string;
  operationId: string;
  beaconUid: string;
  taskType: number;
  submittedAt: string;
}

// =========================================
// CONTEXT DEFINITION
// Defines the submitted task state and its
// setter function for consuming components.
// =========================================

interface SubmittedTasksContextValue {
  submittedTasks: SubmittedTask[];

  setSubmittedTasks: React.Dispatch<
    React.SetStateAction<SubmittedTask[]>
  >;
}

const SubmittedTasksContext =
  createContext<SubmittedTasksContextValue | null>(null);

interface SubmittedTasksProviderProps {
  children: ReactNode;
}

// =========================================
// SUBMITTED TASKS PROVIDER
// Provides shared submitted task state to
// components within the application.
// =========================================

export function SubmittedTasksProvider({
  children,
}: SubmittedTasksProviderProps) {
  // Store the tasks currently submitted during this session.
  const [submittedTasks, setSubmittedTasks] =
    useState<SubmittedTask[]>([]);

  return (
    <SubmittedTasksContext.Provider
      value={{
        submittedTasks,
        setSubmittedTasks,
      }}
    >
      {children}
    </SubmittedTasksContext.Provider>
  );
}

// =========================================
// SUBMITTED TASKS HOOK
// Provides access to submitted task state
// and its setter function.
// =========================================

export function useSubmittedTasks() {
  const context = useContext(SubmittedTasksContext);

  // Ensure the hook is used within its required provider.
  if (!context) {
    throw new Error(
      'useSubmittedTasks must be used inside SubmittedTasksProvider.',
    );
  }

  return context;
}

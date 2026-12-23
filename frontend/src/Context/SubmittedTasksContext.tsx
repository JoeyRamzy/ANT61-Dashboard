
import {
  createContext,
  useContext,
  useState,
} from 'react';

import type { ReactNode } from 'react';

export interface SubmittedTask {
  taskUid: string;
  operationId: string;
  beaconUid: string;
  taskType: number;
  submittedAt: string;
}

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

export function SubmittedTasksProvider({
  children,
}: SubmittedTasksProviderProps) {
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

export function useSubmittedTasks() {
  const context = useContext(SubmittedTasksContext);

  if (!context) {
    throw new Error(
      'useSubmittedTasks must be used inside SubmittedTasksProvider.'
    );
  }

  return context;
}

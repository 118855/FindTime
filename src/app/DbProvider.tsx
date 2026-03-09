import React, { createContext, useContext, useEffect, useState } from 'react';
import * as SQLite from 'expo-sqlite';
import { openDatabase, initSchema } from '../db/schema';

interface DbContextValue {
  db: SQLite.SQLiteDatabase | null;
  isReady: boolean;
}

const DbContext = createContext<DbContextValue>({ db: null, isReady: false });

export function DbProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    (async () => {
      const database = await openDatabase();
      await initSchema(database);
      setDb(database);
      setIsReady(true);
    })();
  }, []);

  return (
    <DbContext.Provider value={{ db, isReady }}>
      {children}
    </DbContext.Provider>
  );
}

export function useDb(): SQLite.SQLiteDatabase {
  const { db, isReady } = useContext(DbContext);
  if (!db || !isReady) throw new Error('DB not ready');
  return db;
}

export function useDbReady(): boolean {
  return useContext(DbContext).isReady;
}
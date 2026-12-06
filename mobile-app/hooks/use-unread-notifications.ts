import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { useAuth } from '@/hooks/use-auth';
import { db } from '@/services/firebaseConfig';

export function useUnreadNotifications() {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  const uid = user?.uid || (user as { id?: string } | null)?.id;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window === 'undefined') {
      return;
    }

    if (!uid) {
      setUnreadCount(0);
      return;
    }

    const q = query(
      collection(db, 'users', uid, 'notifications'),
      where('read', '==', false),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setUnreadCount(snapshot.size);
      },
      (err) => {
        console.warn('Okunmamış bildirimler dinlenirken hata:', err);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [uid]);

  return { unreadCount };
}

import { auth, db } from './firebaseConfig';
import { logEvent } from './analytics';
import { dbService } from './dbService';
import { t } from '@/i18n';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail,
  updatePassword as firebaseUpdatePassword,
  deleteUser as firebaseDeleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  User
} from 'firebase/auth';
import { doc, getDoc, deleteDoc, setDoc } from 'firebase/firestore';

export function getAuthErrorMessage(error: any): string {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return t('auth.error.invalidEmail');
    case 'auth/user-disabled':
      return t('auth.error.userDisabled');
    case 'auth/user-not-found':
      return t('auth.error.userNotFound');
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return t('auth.error.invalidCredential');
    case 'auth/email-already-in-use':
      return t('auth.error.emailInUse');
    case 'auth/weak-password':
      return t('auth.error.weakPassword');
    case 'auth/network-request-failed':
      return t('auth.error.networkFailed');
    case 'auth/too-many-requests':
      return t('auth.error.tooManyRequests');
    case 'auth/requires-recent-login':
      return t('auth.error.requiresRecentLogin');
    default:
      return error?.message || t('auth.error.generic');
  }
}

export const getTurkishAuthErrorMessage = getAuthErrorMessage;

export const authService = {
  // Kullanıcı Kaydı (Register)
  register: async (email: string, password: string): Promise<User> => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      return userCredential.user;
    } catch (error) {
      console.error("Kayıt Hatası:", error);
      throw error;
    }
  },

  // Atomik Kayıt ve Firestore Profil Oluşturma (Rollback Güvenceli)
  registerAndCreateProfile: async (
    email: string,
    password: string,
    profileData: {
      name: string;
      city: string;
      position: string;
      level: string;
      avatar?: string;
      phone?: string;
      [key: string]: any;
    }
  ): Promise<User> => {
    const cleanEmail = email.trim().toLowerCase();
    let createdUser: User | null = null;
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      createdUser = userCredential.user;

      await dbService.createUserProfile(createdUser.uid, {
        name: profileData.name.trim(),
        email: cleanEmail,
        city: profileData.city,
        position: profileData.position,
        level: profileData.level,
        ...(profileData.avatar ? { avatar: profileData.avatar } : {}),
        ...(profileData.phone ? { phone: profileData.phone } : {}),
      });

      logEvent('sign_up', { method: 'email' });
      return createdUser;
    } catch (error) {
      console.error("Kayıt ve Profil Oluşturma Hatası:", error);
      // Rollback: Auth hesabı açıldı ancak Firestore dokümanı oluşturulamadıysa kullanıcıyı sil
      if (createdUser) {
        try {
          await firebaseDeleteUser(createdUser);
          console.warn("Rollback başarılı: Yetim Auth hesabı temizlendi:", createdUser.uid);
        } catch (rollbackError) {
          console.error("Rollback sırasında Auth hesabı silinemedi:", rollbackError);
        }
      }
      throw error;
    }
  },

  // Kullanıcı Girişi (Login)
  login: async (email: string, password: string): Promise<User> => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      logEvent('login', { method: 'email' });
      return userCredential.user;
    } catch (error) {
      console.error("Giriş Hatası:", error);
      throw error;
    }
  },

  // Çıkış Yap (Logout)
  logout: async (): Promise<void> => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Çıkış Hatası:", error);
      throw error;
    }
  },

  // Şifre Sıfırlama
  resetPassword: async (email: string): Promise<void> => {
    try {
      const cleanEmail = email.trim();
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (error) {
      console.error("Şifre Sıfırlama Hatası:", error);
      throw error;
    }
  },

  // Şifre Değiştirme (Giriş Yapmış Kullanıcı İçin)
  changePassword: async (newPassword: string): Promise<void> => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error(t('auth.error.noSession'));
      await firebaseUpdatePassword(currentUser, newPassword);
    } catch (error) {
      console.error("Şifre Değiştirme Hatası:", error);
      throw error;
    }
  },

  // Hesap Silme (Compliance)
  deleteUserAccount: async (currentPassword?: string): Promise<void> => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error(t('auth.error.noSession'));

    // Şifre zorunlu: yeniden kimlik doğrulaması yapılmadan Auth hesabı silinemez.
    // Bu kontrol en başta yapılır ki hiçbir Firestore verisi silinmesin.
    if (!currentPassword) {
      // UI (settings.tsx) bu kod ile şifre yeniden doğrulama modalını açar
      const reauthError: any = new Error(t('auth.error.requiresRecentLogin'));
      reauthError.code = 'auth/requires-recent-login';
      throw reauthError;
    }
    if (!currentUser.email) {
      throw new Error(t('auth.error.emailVerifyFailed'));
    }

    // 1) Yeniden kimlik doğrulama — başarısız olursa hiçbir veri silinmez.
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);

    const userRef = doc(db, 'users', currentUser.uid);
    let backupData: any = null;

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        backupData = snap.data();
      }

      // 2) Kullanıcının maç, kulüp ve bildirim verilerini temizle.
      //    Not: Auth hesabı silindikten sonra oturum iptal olur ve firestore.rules
      //    isAuthenticated() nedeniyle bu temizlik reddedilir; bu yüzden temizlik
      //    reauth sonrası, Auth silmeden hemen önce yapılır.
      await dbService.cleanupUserData(currentUser.uid).catch(e => console.warn('Cleanup warning:', e));

      await deleteDoc(userRef);
      // 3) Auth hesabını en son sil
      await firebaseDeleteUser(currentUser);
    } catch (error: any) {
      console.error("Hesap Silme Hatası:", error);
      if (backupData) {
        try {
          await setDoc(userRef, backupData);
        } catch (rollbackErr) {
          console.error("Kullanıcı verisi geri yüklenirken hata:", rollbackErr);
        }
      }
      throw error;
    }
  }
};

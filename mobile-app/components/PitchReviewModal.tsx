import React, { useState, useEffect, useMemo } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TouchableOpacity, 
  ScrollView, 
  TextInput, 
  Image, 
  ActivityIndicator, 
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { AppModal as Modal } from '@/components/AppModal';
import { ReportModal } from '@/components/ReportModal';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/hooks/use-auth';
import { dbService } from '@/services/dbService';
import { appAlert } from '@/services/appAlert';
import { useTranslation } from '@/context/LanguageContext';
import { toLocaleUpper } from '@/i18n';

interface PitchReviewModalProps {
  pitchName?: string;
  visible: boolean;
  onClose: () => void;
}

export const PitchReviewModal: React.FC<PitchReviewModalProps> = ({ pitchName = 'Beşiktaş Arena', visible, onClose }) => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t } = useTranslation();
  const styles = useStyles(theme);
  const [reviews, setReviews] = useState<any[]>([]);
  const [surfaceRating, setSurfaceRating] = useState(5);
  const [showerRating, setShowerRating] = useState(5);
  const [lightingRating, setLightingRating] = useState(5);
  const [parkingRating, setParkingRating] = useState(5);
  const [userComment, setUserComment] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    id: string;
    userId?: string;
    userName?: string;
  } | null>(null);

  const blockedSet = useMemo(() => new Set(user?.blockedUsers || []), [user?.blockedUsers]);
  const visibleReviews = useMemo(() => {
    return reviews.filter(
      (rev) => !rev.userId || rev.userId === user?.uid || !blockedSet.has(rev.userId)
    );
  }, [reviews, user?.uid, blockedSet]);

  const myReview = reviews.find(r => r.userId && user?.uid && r.userId === user.uid);

  useEffect(() => {
    if (!visible || !pitchName) {
      setShowAddForm(false);
      setReportTarget(null);
      return;
    }
    let isMounted = true;
    setLoading(true);
    dbService.getPitchReviews(pitchName).then((remoteReviews) => {
      if (!isMounted) return;
      if (remoteReviews && remoteReviews.length > 0) {
        const mapped = remoteReviews.map(r => ({
          id: r.id || Date.now().toString(),
          userId: r.userId,
          name: r.userName || t('pitchReview.defaultPlayerName'),
          rating: r.rating || 5,
          criteria: r.criteria,
          comment: r.comment,
          dateKey: 'pitchReview.dateNew' as const,
          avatar: r.userAvatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuCKH5OYGgw6kyLLpH5wMB9LQxlysnBPQOzGlTYgCblgjVquca3KkOX5eAQ0rqvOjVr9qEQGj-yP235XnroUuyzg7ZsmyIXWpDnxXISTalw3NzTDuw_ZmQX-Ne1hFDC0eysnPT4qZ1-8DGKiHIfmwdX8oJRjOJuuspWloG3YJSs7bU4_nXnrmNdlVphCmkNnCmyMAplXu8T0BShbsk-UUGhVj3_acb9UxRLlDA44DPG15QZILO7eSCKY16cXOu2I3DQjKW4ccIolcKzm',
        }));
        setReviews(mapped);
      } else {
        setReviews([]);
      }
    }).catch(err => {
      console.error('Tesis yorumları yüklenemedi:', err);
      if (isMounted) setReviews([]);
    }).finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [visible, pitchName]);

  const liveFormAverage = ((surfaceRating + showerRating + lightingRating + parkingRating) / 4).toFixed(1);

  const handleOpenEdit = () => {
    if (myReview) {
      setSurfaceRating(myReview.criteria?.turf ?? 5);
      setShowerRating(myReview.criteria?.showers ?? 5);
      setLightingRating(myReview.criteria?.lighting ?? 5);
      setParkingRating(myReview.criteria?.parking ?? 5);
      setUserComment(myReview.comment || '');
    }
    setShowAddForm(true);
  };

  const handleDeleteReview = () => {
    if (!myReview || submitting) return;

    const doDelete = async () => {
      try {
        setSubmitting(true);
        if (myReview.id) {
          await dbService.deletePitchReview(myReview.id);
        }
        setReviews(prev => prev.filter(r => !(r.userId && user?.uid && r.userId === user.uid)));
        appAlert.alert(t('pitchReview.deletedTitle'), t('pitchReview.deletedMsg'));
      } catch (e) {
        console.error('Silme hatası:', e);
        appAlert.alert(t('common.error'), t('pitchReview.deleteErrorMsg'));
      } finally {
        setSubmitting(false);
      }
    };

    appAlert.confirm(
      t('pitchReview.deleteConfirmTitle'),
      t('pitchReview.deleteConfirmMsg'),
      doDelete,
      { confirmText: t('pitchReview.deleteConfirmYes'), cancelText: t('common.cancel'), destructive: true }
    );
  };

  const handleAddReview = async () => {
    if (submitting) return;
    if (!user?.uid) {
      appAlert.alert(t('pitchReview.loginRequiredTitle'), t('pitchReview.loginRequiredMsg'));
      return;
    }
    setSubmitting(true);
    try {
      const avgNum = parseFloat(liveFormAverage);
      const criteriaObj = {
        turf: surfaceRating,
        showers: showerRating,
        lighting: lightingRating,
        parking: parkingRating,
      };

      const finalComment = userComment.trim();
      const reviewPayload = {
        pitchName,
        userId: user.uid,
        userName: user?.name || t('pitchReview.youPlayerName'),
        userAvatar: user?.avatar,
        rating: avgNum,
        criteria: criteriaObj,
        comment: finalComment,
      };
      const saved = await dbService.savePitchReview(pitchName, reviewPayload);

      const newRev = {
        id: saved?.id || myReview?.id || Date.now().toString(),
        userId: user.uid,
        name: user?.name || t('pitchReview.youPlayerName'),
        rating: avgNum,
        criteria: criteriaObj,
        comment: finalComment,
        dateKey: myReview ? ('pitchReview.dateJustUpdated' as const) : ('pitchReview.dateJustNow' as const),
        avatar: user?.avatar || 'https://lh3.googleusercontent.com/aida-public/AB6AXuDmL5Hz5EJOWErh6AR8u9TjkJdGlp59VyudXCdt-0qrvris37DncsucN9d3WVAIfgM0woMTEEk-pP8Q5RGlqgm2JhZvt-QpZW6zMs29QUq1PnXZDgQhkS0v8jkJHRHGJRg114RpCo09yyL_w7PmiICIU-dlZ4qsb21WWDvr2QDUXk82sNqxgNK--BOb1nRROMskro5IlO--TYYeuXDPeznabVwYIaZ1BOChS3YuHQ98iMHna5Lv975P8F01HCX7lhZDzEKnS1YIpUHG',
      };
      setReviews(prev => [newRev, ...prev.filter(r => !(r.userId && user?.uid && r.userId === user.uid))]);
      setUserComment('');
      setShowAddForm(false);
      appAlert.alert(
        myReview ? t('pitchReview.updatedTitle') : t('pitchReview.savedTitle'),
        myReview ? t('pitchReview.updatedMsg') : t('pitchReview.savedMsg')
      );
    } catch (e) {
      console.error('Yorum ekleme hatası:', e);
      appAlert.alert(t('common.error'), t('pitchReview.saveErrorMsg'));
    } finally {
      setSubmitting(false);
    }
  };

  const averageRating = visibleReviews.length > 0 
    ? (visibleReviews.reduce((sum, r) => sum + (r.rating || 5), 0) / visibleReviews.length).toFixed(1)
    : t('pitchReview.newBadge');

  const avgSurface = visibleReviews.some(r => r.criteria?.turf)
    ? (visibleReviews.reduce((sum, r) => sum + (r.criteria?.turf || r.rating || 5), 0) / visibleReviews.length).toFixed(1)
    : '-';

  const avgShower = visibleReviews.some(r => r.criteria?.showers)
    ? (visibleReviews.reduce((sum, r) => sum + (r.criteria?.showers || r.rating || 4.5), 0) / visibleReviews.length).toFixed(1)
    : '-';

  const avgLighting = visibleReviews.some(r => r.criteria?.lighting)
    ? (visibleReviews.reduce((sum, r) => sum + (r.criteria?.lighting || r.rating || 5), 0) / visibleReviews.length).toFixed(1)
    : '-';

  const avgParking = visibleReviews.some(r => r.criteria?.parking)
    ? (visibleReviews.reduce((sum, r) => sum + (r.criteria?.parking || r.rating || 4), 0) / visibleReviews.length).toFixed(1)
    : '-';

  return (
    <>
    <Modal
      visible={Platform.OS === 'web' ? visible : visible && !reportTarget}
      transparent
      animationType="slide"
      onClose={onClose}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={{ flex: 1 }}
      >
        <View style={styles.overlay}>
        {/* Tap outside backdrop to close */}
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={StyleSheet.absoluteFillObject} />
        </TouchableWithoutFeedback>

        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <MaterialIcons name="stadium" size={24} color={theme.primary} />
              <View style={styles.headerTextCol}>
                <Text style={styles.headerTitle} numberOfLines={1}>{toLocaleUpper(pitchName)}</Text>
                <Text style={styles.headerSub}>{t('pitchReview.headerSub')}</Text>
              </View>
            </View>
            <TouchableOpacity 
              style={styles.closeBtn} 
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityLabel={t('common.close')}
            >
              <MaterialIcons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView 
            contentContainerStyle={styles.body} 
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Overall Score Banner */}
            <View style={styles.scoreBanner}>
              <View style={styles.scoreLeft}>
                <Text style={styles.bigScore}>{averageRating}</Text>
                <View style={styles.starRow}>
                  {[1, 2, 3, 4, 5].map((s) => {
                    const filledCount = visibleReviews.length > 0 ? Math.round(parseFloat(averageRating)) : 0;
                    return (
                      <MaterialIcons
                        key={s}
                        name={s <= filledCount ? 'star' : 'star-border'}
                        size={16}
                        color={s <= filledCount ? theme.primary : theme.textMuted}
                      />
                    );
                  })}
                </View>
                <Text style={styles.totalCount}>{t('pitchReview.totalCount', { count: visibleReviews.length })}</Text>
              </View>

              {/* Criteria Bars */}
              <View style={styles.criteriaRight}>
                {[
                  { label: t('pitchReview.critTurf'), val: avgSurface },
                  { label: t('pitchReview.critShowers'), val: avgShower },
                  { label: t('pitchReview.critLighting'), val: avgLighting },
                  { label: t('pitchReview.critParking'), val: avgParking },
                ].map((crit, i) => (
                  <View key={i} style={styles.critRow}>
                    <Text style={styles.critLabel}>{crit.label}</Text>
                    <Text style={styles.critVal}>{crit.val}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Add Review Button Toggle / Already Reviewed Card */}
            {!showAddForm ? (
              myReview ? (
                <View style={styles.alreadyReviewedBox}>
                  <View style={styles.alreadyReviewedInfo}>
                    <MaterialIcons name="check-circle" size={20} color={theme.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.alreadyReviewedTitle}>{t('pitchReview.alreadyReviewedTitle')}</Text>
                      <Text style={styles.alreadyReviewedSub}>{t('pitchReview.alreadyReviewedSub')}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <TouchableOpacity style={styles.deleteMyReviewBtn} onPress={handleDeleteReview} disabled={submitting} activeOpacity={0.8}>
                      <MaterialIcons name="delete-outline" size={15} color={theme.error || '#ef4444'} />
                      <Text style={styles.deleteMyReviewBtnText}>{t('pitchReview.deleteBtn')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.editMyReviewBtn} onPress={handleOpenEdit} disabled={submitting} activeOpacity={0.8}>
                      <MaterialIcons name="edit" size={15} color={theme.onPrimary} />
                      <Text style={styles.editMyReviewBtnText}>{t('pitchReview.editBtn')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity style={styles.addReviewToggleBtn} onPress={() => setShowAddForm(true)} activeOpacity={0.8}>
                  <MaterialIcons name="rate-review" size={18} color={theme.onPrimary} />
                  <Text style={styles.addReviewToggleText}>{t('pitchReview.writeReviewBtn')}</Text>
                </TouchableOpacity>
              )
            ) : (
              /* Add Review Form */
              <View style={styles.addFormBox}>
                <View style={styles.addFormHeader}>
                  <Text style={styles.addFormTitle}>{myReview ? t('pitchReview.editFormTitle') : t('pitchReview.newFormTitle')}</Text>
                  <View style={styles.liveScoreBadge}>
                    <MaterialIcons name="star" size={16} color="#f59e0b" />
                    <Text style={styles.liveScoreText}>{t('pitchReview.avgBadge', { avg: liveFormAverage })}</Text>
                  </View>
                </View>

                {/* 4 Category Star Selectors */}
                <View style={styles.categoriesBox}>
                  {[
                    { key: 'surface', label: t('pitchReview.critTurf'), val: surfaceRating, set: setSurfaceRating },
                    { key: 'shower', label: t('pitchReview.critShowers'), val: showerRating, set: setShowerRating },
                    { key: 'lighting', label: t('pitchReview.critLighting'), val: lightingRating, set: setLightingRating },
                    { key: 'parking', label: t('pitchReview.critParking'), val: parkingRating, set: setParkingRating },
                  ].map((cat) => (
                    <View key={cat.key} style={styles.catRatingRow}>
                      <Text style={styles.catRatingLabel}>{cat.label}</Text>
                      <View style={styles.starRowSelector}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <TouchableOpacity 
                            key={star} 
                            onPress={() => cat.set(star)} 
                            hitSlop={{ top: 6, bottom: 6, left: 3, right: 3 }}
                          >
                            <MaterialIcons 
                              name={star <= cat.val ? "star" : "star-border"} 
                              size={22} 
                              color={star <= cat.val ? "#f59e0b" : theme.borderSubtle} 
                            />
                          </TouchableOpacity>
                        ))}
                        <Text style={styles.catScoreVal}>{cat.val}.0</Text>
                      </View>
                    </View>
                  ))}
                </View>

                <TextInput
                  style={styles.commentInput}
                  placeholder={t('pitchReview.commentPlaceholder')}
                  placeholderTextColor={theme.textMuted}
                  multiline
                  value={userComment}
                  onChangeText={setUserComment}
                />
                <View style={styles.addFormActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddForm(false)}>
                    <Text style={styles.cancelBtnText}>{t('pitchReview.cancelBtn')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.submitReviewBtn, submitting && { opacity: 0.6 }]} onPress={handleAddReview} disabled={submitting}>
                    {submitting ? (
                      <ActivityIndicator size="small" color={theme.onPrimary} />
                    ) : (
                      <Text style={styles.submitReviewBtnText}>
                        {myReview ? t('pitchReview.updateBtn', { avg: liveFormAverage }) : t('pitchReview.publishBtn', { avg: liveFormAverage })}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Reviews List */}
            <View style={styles.reviewsSection}>
              <Text style={styles.sectionTitle}>{t('pitchReview.reviewsSectionTitle', { count: visibleReviews.length })}</Text>
              {loading ? (
                <View style={styles.emptyReviewsBox}>
                  <ActivityIndicator size="small" color={theme.primary} />
                  <Text style={styles.emptyReviewsSub}>{t('pitchReview.loadingReviews')}</Text>
                </View>
              ) : visibleReviews.length === 0 ? (
                <View style={styles.emptyReviewsBox}>
                  <MaterialIcons name="rate-review" size={38} color={theme.surfaceContainerHighest} />
                  <Text style={styles.emptyReviewsTitle}>{t('pitchReview.emptyTitle')}</Text>
                  <Text style={styles.emptyReviewsSub}>{t('pitchReview.emptySub')}</Text>
                </View>
              ) : (
                [...visibleReviews].sort((a, b) => {
                  const aIsMe = Boolean(a.userId && user?.uid && a.userId === user.uid);
                  const bIsMe = Boolean(b.userId && user?.uid && b.userId === user.uid);
                  if (aIsMe) return -1;
                  if (bIsMe) return 1;
                  return 0;
                }).map((rev) => {
                const isMine = Boolean(rev.userId && user?.uid && rev.userId === user.uid);
                return (
                  <View key={rev.id} style={[styles.reviewCard, isMine && styles.myReviewCard]}>
                    <Image source={{ uri: rev.avatar }} style={styles.revAvatar} />
                    <View style={styles.revContent}>
                      <View style={styles.revHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <Text style={[styles.revName, isMine && { color: theme.primary }]}>{rev.name}</Text>
                          {isMine && (
                            <View style={styles.myPill}>
                              <Text style={styles.myPillText}>{t('pitchReview.yourReviewBadge')}</Text>
                            </View>
                          )}
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={styles.revDate}>{rev.dateKey ? t(rev.dateKey) : (rev.date || t('pitchReview.dateNew'))}</Text>
                          {isMine ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <TouchableOpacity onPress={handleOpenEdit} disabled={submitting} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.pencilTouch}>
                                <MaterialIcons name="edit" size={16} color={theme.primary} />
                              </TouchableOpacity>
                              <TouchableOpacity onPress={handleDeleteReview} disabled={submitting} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.trashTouch}>
                                <MaterialIcons name="delete-outline" size={16} color={theme.error || '#ef4444'} />
                              </TouchableOpacity>
                            </View>
                          ) : (
                            <TouchableOpacity
                              onPress={() =>
                                setReportTarget({
                                  id: rev.id,
                                  userId: rev.userId,
                                  userName: rev.name,
                                })
                              }
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              style={styles.reportTouch}
                              accessibilityLabel={t('pitchReview.reportReviewA11y')}
                              accessibilityRole="button"
                            >
                              <MaterialCommunityIcons name="flag-outline" size={16} color={theme.textMuted} />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                      <View style={styles.revStars}>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <MaterialIcons 
                            key={s} 
                            name="star" 
                            size={12} 
                            color={s <= Math.round(rev.rating || 5) ? theme.primary : theme.surfaceContainerHighest} 
                          />
                        ))}
                        <Text style={styles.revStarScore}>{(rev.rating || 5).toFixed?.(1) ?? rev.rating}</Text>
                      </View>

                      {rev.criteria && (
                        <View style={styles.revCriteriaPills}>
                          {rev.criteria.turf != null && <Text style={styles.revCritPill}>⚽ {rev.criteria.turf}</Text>}
                          {rev.criteria.showers != null && <Text style={styles.revCritPill}>🚿 {rev.criteria.showers}</Text>}
                          {rev.criteria.lighting != null && <Text style={styles.revCritPill}>💡 {rev.criteria.lighting}</Text>}
                          {rev.criteria.parking != null && <Text style={styles.revCritPill}>🚗 {rev.criteria.parking}</Text>}
                        </View>
                      )}

                      {Boolean(rev.comment) && <Text style={styles.revComment}>{rev.comment}</Text>}
                    </View>
                  </View>
                );
              }))}
            </View>

            {/* Bottom Close Button so user can easily exit from the bottom too */}
            <TouchableOpacity style={styles.bottomCloseBtn} onPress={onClose} activeOpacity={0.8}>
              <MaterialIcons name="close" size={18} color={theme.textMuted} />
              <Text style={styles.bottomCloseBtnText}>{t('pitchReview.bottomCloseBtn')}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>

  {reportTarget && (
    <ReportModal
      visible={Boolean(reportTarget)}
      onClose={() => setReportTarget(null)}
      targetType="pitch_review"
      targetId={reportTarget.id}
      targetUserId={reportTarget.userId}
      targetUserName={reportTarget.userName}
      contextId={pitchName}
      zIndex={105000}
    />
  )}
  </>
  );
};

const useStyles = (theme: any) => StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: { 
    backgroundColor: theme.background, 
    borderTopLeftRadius: 24, 
    borderTopRightRadius: 24, 
    maxHeight: '90%', 
    paddingBottom: 20 
  },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingHorizontal: 20, 
    paddingVertical: 18, 
    borderBottomWidth: 1, 
    borderBottomColor: theme.border 
  },
  headerTitleRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 10, 
    flex: 1, 
    marginRight: 10 
  },
  headerTextCol: { flex: 1 },
  headerTitle: { fontFamily: Fonts.headlineBold, fontSize: 15, color: theme.text, letterSpacing: -0.3 },
  headerSub: { fontFamily: Fonts.body, fontSize: 9, color: theme.primary, fontWeight: 'bold', letterSpacing: 0.8 },
  closeBtn: { 
    width: 36, 
    height: 36, 
    borderRadius: 18, 
    backgroundColor: theme.surfaceContainerHighest, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  body: { padding: 20, gap: 18 },
  scoreBanner: { 
    flexDirection: 'row', 
    backgroundColor: theme.surface, 
    borderRadius: 16, 
    padding: 16, 
    borderWidth: 1, 
    borderColor: theme.border, 
    alignItems: 'center' 
  },
  scoreLeft: { 
    alignItems: 'center', 
    paddingRight: 16, 
    borderRightWidth: 1, 
    borderRightColor: theme.border 
  },
  bigScore: { fontFamily: Fonts.headlineBold, fontSize: 34, color: theme.primary, fontStyle: 'italic', lineHeight: 38 },
  starRow: { flexDirection: 'row', gap: 2, marginVertical: 4 },
  totalCount: { fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted },
  criteriaRight: { flex: 1, paddingLeft: 14, gap: 6 },
  critRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  critLabel: { fontFamily: Fonts.body, fontSize: 11, color: theme.text },
  critVal: { fontFamily: Fonts.headlineBold, fontSize: 11, color: theme.primary },
  addReviewToggleBtn: { 
    backgroundColor: theme.primary, 
    paddingVertical: 13, 
    borderRadius: 12, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 8 
  },
  addReviewToggleText: { fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.onPrimary, letterSpacing: 1 },
  addFormBox: { 
    backgroundColor: theme.surfaceContainer, 
    borderRadius: 14, 
    padding: 16, 
    borderWidth: 1, 
    borderColor: `${theme.primary}4D`, 
    gap: 12 
  },
  addFormHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addFormTitle: { fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.text, letterSpacing: 0.5 },
  liveScoreBadge: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 4, 
    backgroundColor: 'rgba(245, 158, 11, 0.15)', 
    paddingHorizontal: 8, 
    paddingVertical: 3, 
    borderRadius: 8 
  },
  liveScoreText: { fontFamily: Fonts.headlineBold, fontSize: 12, color: '#f59e0b' },
  categoriesBox: { backgroundColor: theme.surface, borderRadius: 10, padding: 12, gap: 10 },
  catRatingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catRatingLabel: { fontFamily: Fonts.headline, fontSize: 12, color: theme.text },
  starRowSelector: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  starTouch: { padding: 2 },
  catScoreVal: { fontFamily: Fonts.headlineBold, fontSize: 12, color: '#f59e0b', width: 24, textAlign: 'right' },
  commentInput: { 
    backgroundColor: theme.surface, 
    borderRadius: 8, 
    padding: 12, 
    color: theme.text, 
    fontFamily: Fonts.body, 
    fontSize: 13, 
    height: 70, 
    textAlignVertical: 'top' 
  },
  addFormActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: theme.surfaceContainerHighest },
  cancelBtnText: { fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.textMuted },
  submitReviewBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8, backgroundColor: theme.primary },
  submitReviewBtnText: { fontFamily: Fonts.headlineBold, fontSize: 12, color: theme.onPrimary },
  alreadyReviewedBox: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderColor: 'rgba(34, 197, 94, 0.3)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  alreadyReviewedInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  alreadyReviewedTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.primary,
  },
  alreadyReviewedSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  editMyReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  editMyReviewBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.onPrimary,
  },
  deleteMyReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  deleteMyReviewBtnText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 11,
    color: theme.error || '#ef4444',
  },
  reviewsSection: { gap: 12 },
  sectionTitle: { fontFamily: Fonts.headlineBold, fontSize: 12, color: `${theme.primary}CC`, letterSpacing: 1.5 },
  reviewCard: { flexDirection: 'row', gap: 12, backgroundColor: theme.surface, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.borderSubtle },
  myReviewCard: {
    borderColor: `${theme.primary}80`,
    borderWidth: 1.5,
    backgroundColor: `${theme.primary}0D`,
  },
  myPill: {
    backgroundColor: `${theme.primary}25`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  myPillText: {
    fontFamily: Fonts.headlineBold,
    fontSize: 9,
    color: theme.primary,
    letterSpacing: 0.5,
  },
  pencilTouch: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: `${theme.primary}20`,
  },
  trashTouch: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  reportTouch: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: theme.surfaceContainerHighest,
  },
  revAvatar: { width: 36, height: 36, borderRadius: 18 },
  revContent: { flex: 1 },
  revHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  revName: { fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.text },
  revDate: { fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted },
  revStars: { flexDirection: 'row', alignItems: 'center', gap: 2, marginVertical: 4 },
  revStarScore: { fontFamily: Fonts.bodyBold, fontSize: 10, color: theme.primary, marginLeft: 4 },
  revCriteriaPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
  revCritPill: { fontFamily: Fonts.body, fontSize: 10, color: theme.textMuted, backgroundColor: theme.surfaceContainerHighest, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  revComment: { fontFamily: Fonts.body, fontSize: 12, color: theme.textMuted, lineHeight: 16, marginTop: 2 },
  emptyReviewsBox: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.borderSubtle,
    gap: 6,
  },
  emptyReviewsTitle: {
    fontFamily: Fonts.headlineBold,
    fontSize: 13,
    color: theme.text,
    textAlign: 'center',
    marginTop: 4,
  },
  emptyReviewsSub: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: theme.textMuted,
    textAlign: 'center',
  },
  bottomCloseBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 6, 
    paddingVertical: 12, 
    borderRadius: 10, 
    backgroundColor: theme.surfaceContainerHighest, 
    marginTop: 8 
  },
  bottomCloseBtnText: { fontFamily: Fonts.headlineBold, fontSize: 13, color: theme.textMuted, letterSpacing: 0.5 },
});

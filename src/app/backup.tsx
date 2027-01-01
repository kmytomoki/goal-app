import { router } from 'expo-router';

import { BackupPanel } from '@/ui/backup-panel';

export default function Backup() {
  return <BackupPanel onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

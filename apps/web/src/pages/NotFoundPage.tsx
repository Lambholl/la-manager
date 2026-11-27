import { House, SearchX } from 'lucide-react'
import type { ReactElement } from 'react'
import { useLocation } from 'wouter'
import { Button } from '../components/Button.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { MainLayout } from './MainLayout.tsx'
import styles from './NotFoundPage.module.css'

/** 地址不对应任何页面时，显示提示和回到首页的按钮。 */
export function NotFoundPage(): ReactElement {
  const t = useTranslate()
  const [, navigate] = useLocation()
  return (
    <MainLayout page={null}>
      <div className={styles.page}>
        <span className={styles.icon}>
          <SearchX size={28} aria-hidden />
        </span>
        <p className={styles.message}>{t('pageNotFound')}</p>
        <Button icon={<House size={16} aria-hidden />} onClick={() => navigate('/')}>
          {t('backToHome')}
        </Button>
      </div>
    </MainLayout>
  )
}

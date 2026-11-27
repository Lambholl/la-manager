import { FolderOpen, LogIn } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactElement } from 'react'
import { Link } from 'wouter'
import { getErrorMessage } from '../api/error-message.ts'
import { Button } from '../components/Button.tsx'
import { Checkbox } from '../components/Checkbox.tsx'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { TextField } from '../components/TextField.tsx'
import { LOCALES, LOCALE_NAMES } from '../i18n/translate.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { usePreferences } from '../preferences/preferences-context.ts'
import { useSession } from '../session/session-context.ts'
import styles from './LoginPage.module.css'

/** 显示登录表单和界面语言选择；有公开根目录时另有浏览公开文件的链接。 */
export function LoginPage(): ReactElement {
  const t = useTranslate()
  const { session, logIn } = useSession()
  const { locale, setLocale } = usePreferences()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isPersistent, setIsPersistent] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUsernameInvalid, setIsUsernameInvalid] = useState(false)
  const [isPasswordInvalid, setIsPasswordInvalid] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const errorId = useId()

  // 只在提交时校验；改动输入框就撤掉这个框的错误，两个框都没有错误时一并撤掉提示。
  function handleUsernameChange(event: ChangeEvent<HTMLInputElement>): void {
    setUsername(event.target.value)
    setIsUsernameInvalid(false)
    if (!isPasswordInvalid) {
      setErrorMessage(null)
    }
  }

  function handlePasswordChange(event: ChangeEvent<HTMLInputElement>): void {
    setPassword(event.target.value)
    setIsPasswordInvalid(false)
    if (!isUsernameInvalid) {
      setErrorMessage(null)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const isUsernameEmpty = username === ''
    const isPasswordEmpty = password === ''
    if (isUsernameEmpty || isPasswordEmpty) {
      setIsUsernameInvalid(isUsernameEmpty)
      setIsPasswordInvalid(isPasswordEmpty)
      setErrorMessage(t('loginFieldsRequired'))
      const firstInvalidRef = isUsernameEmpty ? usernameRef : passwordRef
      firstInvalidRef.current?.focus()
      return
    }
    setIsSubmitting(true)
    setErrorMessage(null)
    // 登录成功后登录页的路由转到 next 参数指定的页面，这个组件随即卸载。
    logIn({ username, password, isPersistent }).catch((error: unknown) => {
      setErrorMessage(getErrorMessage(t, error))
      setIsSubmitting(false)
    })
  }

  return (
    <div className={styles.page}>
      <div className={styles.corner}>
        <SegmentedControl
          label={t('language')}
          value={locale}
          options={LOCALES.map((option) => ({ value: option, label: LOCALE_NAMES[option] }))}
          onValueChange={setLocale}
        />
      </div>
      <form className={styles.card} noValidate onSubmit={handleSubmit}>
        <h1 className={styles.brand}>
          <span className={styles.logo} aria-hidden>
            λ
          </span>
          manager
        </h1>
        <TextField
          label={t('username')}
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          ref={usernameRef}
          isInvalid={isUsernameInvalid}
          aria-describedby={isUsernameInvalid ? errorId : undefined}
          value={username}
          onChange={handleUsernameChange}
        />
        <TextField
          label={t('password')}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          ref={passwordRef}
          isInvalid={isPasswordInvalid}
          aria-describedby={isPasswordInvalid ? errorId : undefined}
          value={password}
          onChange={handlePasswordChange}
        />
        <label className={styles.remember}>
          <Checkbox checked={isPersistent} onCheckedChange={setIsPersistent} />
          {t('keepLoggedIn')}
        </label>
        {errorMessage === null ? null : (
          <p id={errorId} className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}
        <Button
          type="submit"
          variant="primary"
          icon={<LogIn size={16} aria-hidden />}
          disabled={isSubmitting}
        >
          {t('logIn')}
        </Button>
        {session.identity === 'visitor' && session.hasPublicRoot ? (
          <Link href="/" className={styles.publicLink}>
            <FolderOpen size={16} aria-hidden />
            {t('browsePublicFiles')}
          </Link>
        ) : null}
      </form>
    </div>
  )
}

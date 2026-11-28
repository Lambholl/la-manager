import { Search, X } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactElement } from 'react'
import { IconButton } from '../components/IconButton.tsx'
import { TextField } from '../components/TextField.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './SearchForm.module.css'

/** SearchForm 的参数。 */
export interface SearchFormProps {
  /** 当前的搜索关键词，没有搜索时为空字符串；只作为输入框的初始内容。 */
  activeQuery: string
  /** 按回车时以去掉首尾空白的关键词触发，点清除按钮时以空字符串触发。 */
  onSearch: (query: string) => void
}

/** 显示按文件名搜索的输入框；正在搜索时另有清除搜索的按钮。 */
export function SearchForm({ activeQuery, onSearch }: SearchFormProps): ReactElement {
  const t = useTranslate()
  const [query, setQuery] = useState(activeQuery)

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    onSearch(query.trim())
  }

  return (
    <form role="search" className={styles.form} onSubmit={handleSubmit}>
      <TextField
        className={styles.field}
        label={t('searchFileName')}
        isLabelHidden
        placeholder={t('searchFileName')}
        type="search"
        enterKeyHint="search"
        icon={<Search size={16} aria-hidden />}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {activeQuery === '' ? null : (
        <IconButton icon={<X size={18} />} label={t('clearSearch')} onClick={() => onSearch('')} />
      )}
    </form>
  )
}

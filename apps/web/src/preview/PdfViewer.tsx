import { GlobalWorkerOptions, getDocument, version } from 'pdfjs-dist'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './PdfViewer.module.css'

GlobalWorkerOptions.workerSrc = workerUrl

// 与 vite.config.ts 里复制 pdf.js 数据文件的路径一致。
const DATA_URL = `/assets/pdfjs-${version}/`

/** PdfViewer 的参数。 */
export interface PdfViewerProps {
  /** PDF 文件的地址。 */
  url: string
  /** 文件无法打开（格式不对、有密码、读取失败）时触发一次。 */
  onError: () => void
}

/** 一页的页码和缩放为 1 时的尺寸，尺寸已计入页面的旋转。 */
interface PageInfo {
  pageNumber: number
  width: number
  height: number
}

interface LoadedDocument {
  pdf: PDFDocumentProxy
  pages: PageInfo[]
}

interface PdfPageProps {
  pdf: PDFDocumentProxy
  page: PageInfo
  label: string
  scroller: HTMLElement
}

function PdfPage({
  pdf,
  page: { pageNumber, width, height },
  label,
  scroller,
}: PdfPageProps): ReactElement {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (canvas === null) {
      return
    }
    let isCanceled = false
    let renderTask: RenderTask | null = null
    // 页面快滚动到可见范围时才渲染，长文档不会一打开就渲染全部页面。
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return
        }
        observer.disconnect()
        pdf
          .getPage(pageNumber)
          .then((page) => {
            if (isCanceled) {
              return undefined
            }
            // 按画布当前的显示宽度和屏幕像素比渲染，高分屏上不发虚。
            const viewport = page.getViewport({
              scale: (canvas.clientWidth * window.devicePixelRatio) / width,
            })
            canvas.width = Math.floor(viewport.width)
            canvas.height = Math.floor(viewport.height)
            renderTask = page.render({ canvas, viewport })
            return renderTask.promise
          })
          // 关闭预览时取消渲染会以 RenderingCancelledException 拒绝，不用处理。其他错误只让这一页留白：
          // 文档本身已经打开，其余页面照常显示。
          .catch(() => undefined)
      },
      { root: scroller, rootMargin: '100% 0px' },
    )
    observer.observe(canvas)
    return () => {
      isCanceled = true
      observer.disconnect()
      renderTask?.cancel()
    }
  }, [canvas, pdf, pageNumber, width, scroller])

  return (
    <canvas
      ref={setCanvas}
      className={styles.page}
      style={{ aspectRatio: `${width} / ${height}` }}
      role="img"
      aria-label={label}
    />
  )
}

/** 逐页显示 PDF，页宽随容器宽度变化。 */
export function PdfViewer({ url, onError }: PdfViewerProps): ReactElement {
  const t = useTranslate()
  const [document, setDocument] = useState<LoadedDocument | null>(null)
  // 存成 state：页面要等滚动容器挂载后才能用它观察自己是否可见。
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const onErrorRef = useRef(onError)

  useLayoutEffect(() => {
    onErrorRef.current = onError
  })

  useEffect(() => {
    let isCanceled = false
    const task = getDocument({
      url,
      cMapUrl: `${DATA_URL}cmaps/`,
      standardFontDataUrl: `${DATA_URL}standard_fonts/`,
      wasmUrl: `${DATA_URL}wasm/`,
      iccUrl: `${DATA_URL}iccs/`,
    })
    task.promise
      .then(async (pdf) => {
        const pages: PageInfo[] = []
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const { width, height } = (await pdf.getPage(pageNumber)).getViewport({ scale: 1 })
          pages.push({ pageNumber, width, height })
        }
        if (!isCanceled) {
          setDocument({ pdf, pages })
        }
      })
      .catch(() => {
        if (!isCanceled) {
          onErrorRef.current()
        }
      })
    return () => {
      isCanceled = true
      // destroy 只在 worker 已经出错时拒绝，这时文档本来就打不开了，不需要再处理。
      task.destroy().catch(() => undefined)
    }
  }, [url])

  return (
    <div ref={setScroller} className={styles.scroller}>
      {document === null || scroller === null ? (
        <StatusPanel status="loading" />
      ) : (
        document.pages.map((page) => (
          <PdfPage
            key={page.pageNumber}
            pdf={document.pdf}
            page={page}
            label={t('pdfPage', page.pageNumber, document.pages.length)}
            scroller={scroller}
          />
        ))
      )}
    </div>
  )
}

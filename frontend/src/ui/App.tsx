import { useEffect, useMemo, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import toast, { Toaster } from 'react-hot-toast'
import type { ConnectBody } from './api'
import {
  apiChangePasswords,
  apiConnect,
  apiCountLocalUsers,
  apiLastShutdown,
  apiRdpConnections,
  apiRenameUsers,
  type RdpMode,
  type RdpQueryResponse,
  type ShutdownEvent,
} from './api'

type ActivePanel = 'passwords' | 'rename' | 'userCount' | 'rdp' | 'shutdown'

type PasswordResult = {
  changed: { user: string; password: string }[]
  failed: string[]
}

type RenameResult = {
  renamed: string[]
  failed: string[]
}

const EXCLUDED_ACCOUNTS = [
  'WDAGUtilityAccount',
  'administrator',
  'wavenet',
  'DefaultAccount',
  'Guest',
  'MSSQLSERVER*',
  'SQLEXPRESS*',
  'BEJERMAN*',
] as const

const WINRM_USERNAME = 'wavenet'

const parseList = (input: string): string[] =>
  input
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean)

const getErrorMessage = (error: unknown): string => {
  if (isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: string; message?: string } | undefined)?.detail
    const message = (error.response?.data as { message?: string } | undefined)?.message
    return detail || message || error.message || 'Error de red'
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Ocurrió un error inesperado'
}

const downloadTextFile = (filename: string, lines: string[]) => {
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const BrandMark = () => (
  <svg viewBox="0 0 28 28" fill="none" className="h-7 w-7 shrink-0" aria-hidden="true">
    <rect width="28" height="28" rx="8" className="fill-accent" />
    <rect x="6" y="7" width="16" height="5.5" rx="1.5" stroke="#ffffff" strokeWidth="1.5" />
    <rect x="6" y="15.5" width="16" height="5.5" rx="1.5" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="1.5" />
    <circle cx="9.5" cy="9.75" r="1" fill="#ffffff" fillOpacity="0.65" />
    <circle cx="9.5" cy="18.25" r="1" fill="#ffffff" />
  </svg>
)

const SunIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
  </svg>
)

const MoonIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
  </svg>
)

const KeyNavIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 9Z" />
  </svg>
)

const RenameNavIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
  </svg>
)

const UsersNavIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
  </svg>
)

const RdpNavIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 0 1-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0 1 15 18.257V17.25m6-12V15a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15V5.25m18 0A2.25 2.25 0 0 0 18.75 3H5.25A2.25 2.25 0 0 0 3 5.25m18 0V12a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 12V5.25" />
  </svg>
)

const PowerNavIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M5.636 5.636a9 9 0 1 0 12.728 0M12 3v9" />
  </svg>
)

const CopyIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75" />
  </svg>
)

const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" strokeWidth={1.75} stroke="currentColor" className="h-4 w-4" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
  </svg>
)

const SpinnerIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 animate-spin" aria-hidden="true">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
    <path className="opacity-85" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z" />
  </svg>
)

const NAV_ITEMS: { key: ActivePanel; label: string; summary: string; Icon: () => JSX.Element }[] = [
  {
    key: 'passwords',
    label: 'Cambio de contraseñas',
    summary: 'Rotación segura o manual de claves locales',
    Icon: KeyNavIcon,
  },
  {
    key: 'rename',
    label: 'Cambio de nombre',
    summary: 'Renombrado en lote de cuentas existentes',
    Icon: RenameNavIcon,
  },
  {
    key: 'userCount',
    label: 'Usuarios locales',
    summary: 'Conteo de cuentas activas excluyendo sistema',
    Icon: UsersNavIcon,
  },
  {
    key: 'rdp',
    label: 'Conexiones RDP',
    summary: 'Auditoría de ingresos por IP y rango horario',
    Icon: RdpNavIcon,
  },
  {
    key: 'shutdown',
    label: 'Último apagado',
    summary: 'Inspección del evento 1074 en el registro System',
    Icon: PowerNavIcon,
  },
]

const RDP_MODES: { mode: RdpMode; title: string; detail: string }[] = [
  { mode: 1, title: 'IP en últimos días', detail: 'Busca una IP específica en un rango de días' },
  { mode: 2, title: 'Todas las conexiones', detail: 'Lista todos los registros RDP del período' },
  { mode: 3, title: 'IP en últimas horas', detail: 'Verifica una IP específica en horas recientes' },
]

const App = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('theme')
    return saved === 'dark' ? 'dark' : 'light'
  })

  useEffect(() => {
    localStorage.setItem('theme', theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  const [connectForm, setConnectForm] = useState<ConnectBody>({
    host: '',
    username: WINRM_USERNAME,
    password: '',
    use_https: true,
    port: 5986,
    ignore_cert: true,
  })
  const [isConnecting, setIsConnecting] = useState(false)
  const [connectedHost, setConnectedHost] = useState<string | null>(null)
  const [hostname, setHostname] = useState<string | null>(null)

  const [activePanel, setActivePanel] = useState<ActivePanel>('passwords')

  const [usersInput, setUsersInput] = useState('')
  const usersList = useMemo(() => parseList(usersInput), [usersInput])
  const [autoGenerate, setAutoGenerate] = useState(true)
  const [manualPasswords, setManualPasswords] = useState<Record<string, string>>({})
  const [isChangingPasswords, setIsChangingPasswords] = useState(false)
  const [passwordResult, setPasswordResult] = useState<PasswordResult | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordCopyStatus, setPasswordCopyStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [copiedUser, setCopiedUser] = useState<string | null>(null)

  const [renameCurrentInput, setRenameCurrentInput] = useState('')
  const [renameNewInput, setRenameNewInput] = useState('')
  const currentNames = useMemo(() => parseList(renameCurrentInput), [renameCurrentInput])
  const newNames = useMemo(() => parseList(renameNewInput), [renameNewInput])
  const [isRenamingUsers, setIsRenamingUsers] = useState(false)
  const [renameResult, setRenameResult] = useState<RenameResult | null>(null)
  const [renameError, setRenameError] = useState<string | null>(null)

  const [userCount, setUserCount] = useState<number | null>(null)
  const [userCountError, setUserCountError] = useState<string | null>(null)
  const [isFetchingUserCount, setIsFetchingUserCount] = useState(false)

  const [shutdownResult, setShutdownResult] = useState<ShutdownEvent | null>(null)
  const [shutdownError, setShutdownError] = useState<string | null>(null)
  const [isFetchingShutdown, setIsFetchingShutdown] = useState(false)

  const [rdpMode, setRdpMode] = useState<RdpMode>(2)
  const [rdpIp, setRdpIp] = useState('')
  const [rdpDays, setRdpDays] = useState(7)
  const [rdpHours, setRdpHours] = useState(1)
  const [rdpResult, setRdpResult] = useState<RdpQueryResponse | null>(null)
  const [rdpError, setRdpError] = useState<string | null>(null)
  const [isFetchingRdp, setIsFetchingRdp] = useState(false)

  const hostInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setManualPasswords((prev) => {
      const next: Record<string, string> = {}
      usersList.forEach((user) => {
        next[user] = prev[user] ?? ''
      })
      return next
    })
  }, [usersList])

  const updateConnectField = <K extends keyof ConnectBody>(field: K, value: ConnectBody[K]) => {
    setConnectForm((prev) => ({ ...prev, [field]: value }))
  }

  const buildConnectPayload = (): ConnectBody => ({
    ...connectForm,
    host: connectForm.host.trim(),
    username: WINRM_USERNAME,
    password: connectForm.password,
  })

  const clearOperationalResults = () => {
    setPasswordResult(null)
    setPasswordError(null)
    setPasswordCopyStatus('idle')
    setRenameResult(null)
    setRenameError(null)
    setUserCount(null)
    setUserCountError(null)
    setShutdownResult(null)
    setShutdownError(null)
    setRdpResult(null)
    setRdpError(null)
  }

  const handleConnect = async () => {
    clearOperationalResults()

    if (!connectForm.host.trim()) {
      toast.error('Ingrese la dirección IP o el nombre del servidor Windows')
      hostInputRef.current?.focus()
      return
    }

    if (!connectForm.password) {
      toast.error('Ingrese la contraseña')
      return
    }

    setIsConnecting(true)
    try {
      const payload = buildConnectPayload()
      const { hostname: remoteHostname } = await apiConnect(payload)
      setConnectedHost(payload.host)
      setHostname(remoteHostname)
      toast.success(`Conectado a ${remoteHostname}`)
    } catch (error) {
      setConnectedHost(null)
      setHostname(null)
      toast.error(getErrorMessage(error))
    } finally {
      setIsConnecting(false)
    }
  }

  const handleNewConnection = () => {
    setConnectedHost(null)
    setHostname(null)
    clearOperationalResults()
    setConnectForm((prev) => ({
      ...prev,
      host: '',
      password: '',
      use_https: true,
      port: 5986,
      ignore_cert: true,
    }))
    setTimeout(() => hostInputRef.current?.focus(), 0)
  }

  const passwordSummaryText = useMemo(() => {
    if (!passwordResult || !passwordResult.changed.length) return ''
    return passwordResult.changed.map((item) => `${item.user}: ${item.password}`).join('\n')
  }, [passwordResult])

  const handleChangePasswords = async () => {
    setPasswordError(null)
    setPasswordResult(null)
    setPasswordCopyStatus('idle')

    if (!connectedHost) {
      setPasswordError('Conecte un servidor Windows en el panel izquierdo antes de continuar.')
      return
    }

    if (!usersList.length) {
      setPasswordError('Ingrese al menos un nombre de usuario.')
      return
    }

    if (!autoGenerate) {
      const missing = usersList.filter((user) => !manualPasswords[user]?.trim())
      if (missing.length) {
        setPasswordError(`Complete la contraseña para: ${missing.join(', ')}`)
        return
      }
    }

    setIsChangingPasswords(true)
    try {
      const payload = {
        ...buildConnectPayload(),
        users: usersList,
        auto_generate: autoGenerate,
        passwords: autoGenerate
          ? undefined
          : usersList.reduce<Record<string, string>>((acc, user) => {
              acc[user] = manualPasswords[user]
              return acc
            }, {}),
      }
      const result = await apiChangePasswords(payload)
      setPasswordResult(result)
      if (result.changed.length > 0) {
        toast.success(`${result.changed.length} contraseña(s) actualizada(s)`)
      }
      if (result.failed.length > 0) {
        toast.error(`${result.failed.length} cuenta(s) con error al actualizar`)
      }
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setIsChangingPasswords(false)
    }
  }

  const handleDownloadPasswords = () => {
    if (!passwordResult) return
    const lines = [
      `Host: ${hostname ?? connectedHost ?? ''}`,
      `Fecha: ${new Date().toLocaleString()}`,
      '',
      'Usuarios actualizados:',
      ...passwordResult.changed.map((item) => `${item.user}: ${item.password}`),
      '',
      'Registros fallidos:',
      ...(passwordResult.failed.length ? passwordResult.failed : ['Ninguno']),
    ]
    downloadTextFile('cambios-contraseñas.txt', lines)
    toast.success('Archivo descargado')
  }

  const handleCopyPasswords = async () => {
    if (!passwordSummaryText) return
    try {
      await navigator.clipboard.writeText(passwordSummaryText)
      setPasswordCopyStatus('success')
      toast.success('Copiado al portapapeles')
    } catch (error) {
      console.error('Clipboard copy failed', error)
      setPasswordCopyStatus('error')
      toast.error('No se pudo copiar al portapapeles')
    }
  }

  const handleCopySinglePassword = async (user: string, password: string) => {
    try {
      await navigator.clipboard.writeText(password)
      setCopiedUser(user)
      setTimeout(() => setCopiedUser((prev) => (prev === user ? null : prev)), 1800)
    } catch {
      toast.error('No se pudo copiar la contraseña')
    }
  }

  const handleRenameUsers = async () => {
    setRenameError(null)
    setRenameResult(null)

    if (!connectedHost) {
      setRenameError('Conecte un servidor Windows en el panel izquierdo antes de continuar.')
      return
    }

    if (!currentNames.length) {
      setRenameError('Ingrese al menos un usuario actual para renombrar.')
      return
    }

    if (currentNames.length !== newNames.length) {
      setRenameError(`La cantidad no coincide: ${currentNames.length} actuales y ${newNames.length} nuevos.`)
      return
    }

    setIsRenamingUsers(true)
    try {
      const payload = {
        ...buildConnectPayload(),
        current_names: currentNames,
        new_names: newNames,
      }
      const result = await apiRenameUsers(payload)
      setRenameResult(result)
      if (result.renamed.length > 0) {
        toast.success(`${result.renamed.length} usuario(s) renombrado(s)`)
      }
      if (result.failed.length > 0) {
        toast.error(`${result.failed.length} usuario(s) no se pudieron renombrar`)
      }
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setIsRenamingUsers(false)
    }
  }

  const handleDownloadRename = () => {
    if (!renameResult) return
    const lines = [
      `Host: ${hostname ?? connectedHost ?? ''}`,
      `Fecha: ${new Date().toLocaleString()}`,
      '',
      'Renombrados:',
      ...(renameResult.renamed.length ? renameResult.renamed : ['Ninguno']),
      '',
      'Fallidos:',
      ...(renameResult.failed.length ? renameResult.failed : ['Ninguno']),
    ]
    downloadTextFile('cambios-nombres.txt', lines)
    toast.success('Archivo descargado')
  }

  const handleFetchUserCount = async () => {
    setUserCountError(null)
    setUserCount(null)

    if (!connectedHost) {
      setUserCountError('Conecte un servidor Windows en el panel izquierdo antes de continuar.')
      return
    }

    setIsFetchingUserCount(true)
    try {
      const payload = buildConnectPayload()
      const { count } = await apiCountLocalUsers(payload)
      setUserCount(count)
      toast.success(`Se encontraron ${count} usuario(s) local(es)`)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setIsFetchingUserCount(false)
    }
  }

  const formattedShutdownTime = useMemo(() => {
    if (!shutdownResult?.time) return null
    try {
      return new Date(shutdownResult.time).toLocaleString()
    } catch {
      return shutdownResult.time
    }
  }, [shutdownResult])

  const handleFetchShutdown = async () => {
    setShutdownError(null)
    setShutdownResult(null)

    if (!connectedHost) {
      setShutdownError('Conecte un servidor Windows en el panel izquierdo antes de continuar.')
      return
    }

    setIsFetchingShutdown(true)
    try {
      const payload = buildConnectPayload()
      const { event } = await apiLastShutdown(payload)
      setShutdownResult(event)
      if (event.status === 'found') {
        toast.success('Evento de apagado encontrado')
      } else {
        toast('No se encontraron registros del evento 1074')
      }
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setIsFetchingShutdown(false)
    }
  }

  const handleFetchRdp = async () => {
    setRdpError(null)
    setRdpResult(null)

    if (!connectedHost) {
      setRdpError('Conecte un servidor Windows en el panel izquierdo antes de continuar.')
      return
    }

    if ((rdpMode === 1 || rdpMode === 3) && !rdpIp.trim()) {
      setRdpError('Ingrese una dirección IP para filtrar en el modo seleccionado.')
      return
    }

    setIsFetchingRdp(true)
    try {
      const payload = {
        ...buildConnectPayload(),
        mode: rdpMode,
        ip_address: rdpIp.trim() || undefined,
        days: rdpDays,
        hours: rdpHours,
      }
      const { result } = await apiRdpConnections(payload)
      setRdpResult(result)
      if (result.items.length > 0) {
        toast.success(`${result.items.length} conexión(es) encontrada(s)`)
      } else {
        toast('No se encontraron conexiones para los filtros indicados')
      }
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setIsFetchingRdp(false)
    }
  }

  const formattedRdpItems = useMemo(() => {
    if (!rdpResult?.items?.length) return []
    return rdpResult.items.map((item) => ({
      ...item,
      TimeCreatedLocal: item.TimeCreated ? new Date(item.TimeCreated).toLocaleString() : 'Sin dato',
    }))
  }, [rdpResult])

  const renamePairs = useMemo(() => {
    if (!currentNames.length || currentNames.length !== newNames.length) return []
    return currentNames.map((current, index) => ({
      current,
      next: newNames[index],
    }))
  }, [currentNames, newNames])

  return (
    <div className="min-h-screen flex flex-col">
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3200,
          style: {
            background: 'var(--toast-bg)',
            color: 'var(--toast-text)',
            border: '1px solid var(--toast-border)',
            borderRadius: '8px',
            padding: '12px 16px',
            fontSize: '13px',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.08)',
          },
          success: {
            iconTheme: { primary: '#15803d', secondary: '#ffffff' },
          },
          error: {
            iconTheme: { primary: '#b42318', secondary: '#ffffff' },
          },
        }}
      />

      {!connectedHost ? (
        <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Panel de marca: siempre oscuro */}
          <aside className="pane-dark hidden lg:flex flex-col justify-between p-12 xl:p-16">
            <div className="flex items-center gap-3">
              <BrandMark />
              <span className="text-sm font-medium text-ink">Consola WinRM</span>
            </div>

            <div className="max-w-lg">
              <h1 className="text-4xl font-medium leading-tight tracking-tight text-ink">
                Administración remota de servidores Windows
              </h1>
              <p className="mt-4 text-base leading-relaxed text-ink-2">
                Ejecute operaciones remotas sobre un servidor mediante WinRM. Conéctese para habilitarlas.
              </p>
            </div>
          </aside>

          {/* Formulario de conexión */}
          <main className="relative flex items-center justify-center px-6 py-16">
            <button
              type="button"
              onClick={toggleTheme}
              className="action-secondary absolute right-6 top-6 w-8 p-0"
              aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
              title={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
            >
              {theme === 'light' ? <MoonIcon /> : <SunIcon />}
            </button>

            <form
              className="w-full max-w-sm"
              onSubmit={(event) => {
                event.preventDefault()
                if (!isConnecting) handleConnect()
              }}
            >
              <div className="mb-8 flex items-center gap-3 lg:hidden">
                <BrandMark />
                <span className="text-sm font-medium text-ink">Consola WinRM</span>
              </div>

              <h2 className="text-2xl font-medium tracking-tight text-ink">Conectar a un servidor</h2>
              <p className="mt-2 text-sm text-ink-2">
                Ingrese el host y la contraseña de la cuenta <span className="font-mono text-ink">{WINRM_USERNAME}</span>. Las operaciones se habilitan al validar la conexión.
              </p>

              <div className="mt-8 flex flex-col gap-4">
                <label className="flex flex-col gap-2">
                  <span className="field-label">Host o dirección IP</span>
                  <input
                    ref={hostInputRef}
                    autoFocus
                    className="field-input font-mono"
                    value={connectForm.host}
                    onChange={(event) => updateConnectField('host', event.target.value)}
                    placeholder="192.168.1.100"
                    autoComplete="off"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="field-label">Contraseña</span>
                  <input
                    className="field-input"
                    type="password"
                    value={connectForm.password}
                    onChange={(event) => updateConnectField('password', event.target.value)}
                    autoComplete="off"
                  />
                </label>

                <details className="group rounded-lg border border-line">
                  <summary className="flex h-10 cursor-pointer list-none items-center justify-between px-4 text-[13px] text-ink-2 hover:text-ink">
                    Opciones de conexión
                    <span className="font-mono text-xs text-ink-3">
                      {connectForm.port ?? 5986} · {connectForm.use_https ? 'HTTPS' : 'HTTP'}
                    </span>
                  </summary>
                  <div className="flex flex-col gap-4 border-t border-line p-4">
                    <label className="flex flex-col gap-2">
                      <span className="field-label">Puerto</span>
                      <input
                        className="field-input font-mono tabular-nums"
                        type="number"
                        min={1}
                        value={connectForm.port ?? ''}
                        onChange={(event) => {
                          const value = event.target.value
                          updateConnectField('port', value ? Number(value) : undefined)
                        }}
                        placeholder="5986"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between gap-4 text-[13px] text-ink-2">
                      <span>Cifrado HTTPS (WinRM TLS)</span>
                      <input
                        type="checkbox"
                        checked={connectForm.use_https ?? false}
                        onChange={(event) => updateConnectField('use_https', event.target.checked)}
                        className="check"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between gap-4 text-[13px] text-ink-2">
                      <span>Ignorar certificado autofirmado</span>
                      <input
                        type="checkbox"
                        checked={connectForm.ignore_cert ?? false}
                        onChange={(event) => updateConnectField('ignore_cert', event.target.checked)}
                        className="check"
                      />
                    </label>
                  </div>
                </details>

                <button type="submit" className="action-primary mt-2 w-full" disabled={isConnecting}>
                  {isConnecting ? (
                    <>
                      <SpinnerIcon />
                      Conectando
                    </>
                  ) : (
                    'Conectar'
                  )}
                </button>
              </div>
            </form>
          </main>
        </div>
      ) : (
        <div className="flex min-h-screen flex-col lg:flex-row">
          <aside className="flex shrink-0 flex-col border-b border-line bg-panel lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:border-b-0 lg:border-r">
            <div className="flex h-14 items-center gap-3 px-5">
              <BrandMark />
              <span className="text-sm font-medium text-ink">Consola WinRM</span>
            </div>

            <div className="mx-3 rounded-lg border border-line bg-inset px-3 py-3">
              <div className="flex items-center gap-2">
                <span className="dot dot-ok" aria-hidden="true" />
                <span className="truncate text-sm font-medium text-ink">{hostname || connectedHost}</span>
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-ink-3">
                {connectedHost}:{connectForm.port ?? 5986} · {connectForm.use_https ? 'HTTPS' : 'HTTP'}
              </p>
            </div>

            <nav className="mt-6 flex-1 overflow-y-auto px-3" aria-label="Operaciones disponibles">
              <p className="px-3 pb-2 text-xs font-medium text-ink-3">Operaciones</p>
              <ul className="flex flex-col gap-0.5">
                {NAV_ITEMS.map(({ key, label, summary, Icon }) => {
                  const isActive = activePanel === key
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => setActivePanel(key)}
                        aria-current={isActive ? 'page' : undefined}
                        title={summary}
                        className={`relative flex h-9 w-full items-center gap-3 rounded-lg px-3 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] ${
                          isActive
                            ? 'bg-subtle font-medium text-ink'
                            : 'text-ink-2 hover:bg-subtle hover:text-ink'
                        }`}
                      >
                        {isActive && (
                          <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accent" aria-hidden="true" />
                        )}
                        <span className={isActive ? 'text-accent-text' : 'text-ink-3'}>
                          <Icon />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </nav>

            <div className="flex items-center gap-2 border-t border-line p-3">
              <button
                type="button"
                className="action-secondary flex-1"
                onClick={handleConnect}
                disabled={isConnecting}
              >
                {isConnecting && <SpinnerIcon />}
                Reconectar
              </button>
              <button
                type="button"
                className="action-secondary flex-1"
                onClick={handleNewConnection}
                disabled={isConnecting}
                title="Cambiar servidor"
              >
                Cambiar
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="action-secondary w-8 shrink-0 p-0"
                aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
                title={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
              >
                {theme === 'light' ? <MoonIcon /> : <SunIcon />}
              </button>
            </div>
          </aside>

          <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12 lg:py-12">
            <div className="panel mx-auto max-w-4xl p-6 sm:p-8">
        {activePanel === 'passwords' && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-line pb-4">
              <h1 className="text-xl font-medium tracking-tight text-ink">
                Cambio de contraseñas
              </h1>
              <p className="mt-1 text-sm text-ink-2 max-w-2xl">
                Actualice claves de cuentas locales en el servidor conectado. Si mantiene la generación automática, se crean contraseñas complejas de al menos 8 caracteres.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="users-input" className="text-sm font-medium text-ink">
                  Usuarios locales
                </label>
                <span className="font-mono text-xs text-ink-3 tabular-nums">
                  {usersList.length} {usersList.length === 1 ? 'usuario' : 'usuarios'}
                </span>
              </div>
              <textarea
                id="users-input"
                className="field-input h-28 resize-y font-mono"
                value={usersInput}
                onChange={(event) => setUsersInput(event.target.value)}
                placeholder="Administrador Operador1 Operador2 (separados por espacio, coma o salto de línea)"
              />
            </div>

            <label className="panel-inset flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-ink">
                  Generar contraseñas automáticamente
                </span>
                <span className="block text-xs text-ink-3">
                  Desactive esta opción para definir una contraseña específica para cada cuenta.
                </span>
              </div>
              <input
                type="checkbox"
                checked={autoGenerate}
                onChange={(event) => setAutoGenerate(event.target.checked)}
                className="check"
              />
            </label>

            {!autoGenerate && (
              <div className="panel-inset p-4">
                <p className="field-label">
                  Asignación manual por usuario
                </p>
                <div className="mt-3 flex max-h-64 flex-col gap-3 overflow-y-auto pr-1">
                  {usersList.length === 0 ? (
                    <p className="text-xs text-ink-3">
                      Escriba al menos un usuario arriba para habilitar los campos de contraseña.
                    </p>
                  ) : (
                    usersList.map((user) => (
                      <div
                        key={user}
                        className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[180px_minmax(0,1fr)]"
                      >
                        <span className="font-mono text-xs font-medium text-ink truncate">
                          {user}
                        </span>
                        <input
                          className="field-input"
                          value={manualPasswords[user] ?? ''}
                          onChange={(event) =>
                            setManualPasswords((prev) => ({ ...prev, [user]: event.target.value }))
                          }
                          placeholder="Contraseña nueva"
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {passwordError && (
              <div className="alert alert-danger">
                {passwordError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleChangePasswords}
                className="action-primary w-full sm:w-auto"
                disabled={isChangingPasswords}
              >
                {isChangingPasswords ? (
                  <>
                    <SpinnerIcon />
                    Actualizando contraseñas
                  </>
                ) : (
                  'Cambiar contraseñas'
                )}
              </button>
            </div>

            {passwordResult && (
              <div className="border-t border-line pt-6 flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-medium text-ink">
                      Resultado de la operación
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyPasswords}
                      className="action-secondary"
                      disabled={!passwordResult.changed.length}
                    >
                      <CopyIcon />
                      {passwordCopyStatus === 'success' ? 'Copiado' : 'Copiar lista'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPasswords}
                      className="action-secondary"
                    >
                      <DownloadIcon />
                      Descargar .txt
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="panel-inset px-5 py-4">
                    <p className="text-xs font-medium text-ink-3">Actualizadas</p>
                    <p className="mt-1 font-mono text-3xl font-medium tabular-nums text-ink">
                      {passwordResult.changed.length}
                    </p>
                  </div>
                  <div className="panel-inset px-5 py-4">
                    <p className="text-xs font-medium text-ink-3">Con error</p>
                    <p
                      className={`mt-1 font-mono text-3xl font-medium tabular-nums ${
                        passwordResult.failed.length > 0 ? 'text-danger' : 'text-ink-3'
                      }`}
                    >
                      {passwordResult.failed.length}
                    </p>
                  </div>
                </div>

                {passwordResult.changed.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-line">
                    <table className="min-w-full divide-y divide-line text-sm">
                      <thead className="bg-subtle">
                        <tr>
                          <th className="px-4 py-3 text-left field-label">
                            Usuario
                          </th>
                          <th className="px-4 py-3 text-left field-label">
                            Nueva contraseña
                          </th>
                          <th className="px-4 py-3 text-right field-label">
                            Acción
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line bg-panel">
                        {passwordResult.changed.map((item) => (
                          <tr key={item.user}>
                            <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                              {item.user}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-accent-text select-all">
                              {item.password}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleCopySinglePassword(item.user, item.password)}
                                className="action-link"
                              >
                                {copiedUser === item.user ? 'Copiado' : 'Copiar'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-ink-3">
                    No se actualizaron contraseñas.
                  </p>
                )}

                {passwordResult.failed.length > 0 && (
                  <div className="alert alert-danger">
                    <p className="text-xs font-medium">
                      Cuentas no actualizadas
                    </p>
                    <ul className="mt-2 list-disc pl-5 space-y-1 text-xs text-danger">
                      {passwordResult.failed.map((item, index) => (
                        <li key={`${item}-${index}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activePanel === 'rename' && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-line pb-4">
              <h1 className="text-xl font-medium tracking-tight text-ink">
                Cambio de nombre
              </h1>
              <p className="mt-1 text-sm text-ink-2 max-w-2xl">
                Asigne nuevos nombres a cuentas locales existentes. Ambas listas deben contener exactamente la misma cantidad de elementos y mantener el orden correspondiente.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="rename-current" className="text-sm font-medium text-ink">
                    Nombres actuales
                  </label>
                  <span className="font-mono text-xs text-ink-3 tabular-nums">
                    {currentNames.length}
                  </span>
                </div>
                <textarea
                  id="rename-current"
                  className="field-input h-32 resize-y font-mono"
                  value={renameCurrentInput}
                  onChange={(event) => setRenameCurrentInput(event.target.value)}
                  placeholder="Operador1 Operador2"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="rename-new" className="text-sm font-medium text-ink">
                    Nombres nuevos
                  </label>
                  <span className="font-mono text-xs text-ink-3 tabular-nums">
                    {newNames.length}
                  </span>
                </div>
                <textarea
                  id="rename-new"
                  className="field-input h-32 resize-y font-mono"
                  value={renameNewInput}
                  onChange={(event) => setRenameNewInput(event.target.value)}
                  placeholder="Soporte1 Soporte2"
                />
              </div>
            </div>

            {renamePairs.length > 0 && (
              <div className="panel-inset p-4">
                <p className="field-label">
                  Vista previa del emparejamiento ({renamePairs.length})
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {renamePairs.map((pair, index) => (
                    <div
                      key={`${pair.current}-${pair.next}-${index}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-line bg-panel px-3 py-2 font-mono text-xs"
                    >
                      <span className="text-ink-2 truncate">{pair.current}</span>
                      <span className="text-ink-3">/</span>
                      <span className="font-medium text-accent-text truncate">{pair.next}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {renameError && (
              <div className="alert alert-danger">
                {renameError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRenameUsers}
                className="action-primary w-full sm:w-auto"
                disabled={isRenamingUsers}
              >
                {isRenamingUsers ? (
                  <>
                    <SpinnerIcon />
                    Renombrando usuarios
                  </>
                ) : (
                  'Renombrar usuarios'
                )}
              </button>
            </div>

            {renameResult && (
              <div className="border-t border-line pt-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-medium text-ink">
                    Resultado del renombrado
                  </h2>
                  <button type="button" onClick={handleDownloadRename} className="action-secondary">
                    <DownloadIcon />
                    Descargar .txt
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="panel-inset p-4">
                    <p className="text-xs font-medium text-ink">
                      Renombrados ({renameResult.renamed.length})
                    </p>
                    {renameResult.renamed.length > 0 ? (
                      <ul className="mt-2 space-y-1 font-mono text-xs text-ok">
                        {renameResult.renamed.map((item, index) => (
                          <li key={`${item}-${index}`}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-ink-3">Sin cambios aplicados.</p>
                    )}
                  </div>

                  <div className="panel-inset p-4">
                    <p className="text-xs font-medium text-ink">
                      Errores ({renameResult.failed.length})
                    </p>
                    {renameResult.failed.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-xs text-danger">
                        {renameResult.failed.map((item, index) => (
                          <li key={`${item}-${index}`}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-ink-3">Ninguno.</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activePanel === 'userCount' && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-line pb-4">
              <h1 className="text-xl font-medium tracking-tight text-ink">
                Usuarios locales
              </h1>
              <p className="mt-1 text-sm text-ink-2 max-w-2xl">
                Obtiene la cantidad de cuentas locales habilitadas en el equipo remoto, filtrando cuentas internas del sistema operativo y servicios de base de datos.
              </p>
            </div>

            <div className="panel-inset p-4">
              <p className="field-label">
                Cuentas excluidas del conteo
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {EXCLUDED_ACCOUNTS.map((account) => (
                  <span
                    key={account}
                    className="rounded-md border border-line bg-panel px-3 py-1 font-mono text-xs text-ink-2"
                  >
                    {account}
                  </span>
                ))}
              </div>
            </div>

            {userCountError && (
              <div className="alert alert-danger">
                {userCountError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleFetchUserCount}
                className="action-primary w-full sm:w-auto"
                disabled={isFetchingUserCount}
              >
                {isFetchingUserCount ? (
                  <>
                    <SpinnerIcon />
                    Consultando cuentas
                  </>
                ) : (
                  'Contar usuarios'
                )}
              </button>
            </div>

            {userCount !== null && (
              <div className="border-t border-line pt-6">
                <div className="panel-inset flex flex-wrap items-center justify-between gap-6 px-8 py-8">
                  <div>
                    <p className="text-xs font-medium text-ink-3">
                      Total detectado en {hostname || connectedHost}
                    </p>
                    <p className="mt-1 text-sm text-ink-2">
                      Usuarios locales habilitados fuera de la lista de exclusión
                    </p>
                  </div>
                  <p className="font-mono text-6xl font-medium tracking-tight text-accent-text tabular-nums">
                    {userCount}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {activePanel === 'rdp' && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-line pb-4">
              <h1 className="text-xl font-medium tracking-tight text-ink">
                Conexiones RDP
              </h1>
              <p className="mt-1 text-sm text-ink-2 max-w-2xl">
                Consulta el historial de conexiones de Escritorio Remoto registradas en los logs de eventos de Windows.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-ink">
                Modo de consulta
              </span>
              <div className="grid gap-3 sm:grid-cols-3">
                {RDP_MODES.map((option) => {
                  const selected = rdpMode === option.mode
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      onClick={() => setRdpMode(option.mode)}
                      aria-pressed={selected}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        selected
                          ? 'border-accent bg-accent-soft shadow-[inset_0_0_0_1px_var(--accent)]'
                          : 'border-[color:var(--line-strong)] bg-panel hover:bg-subtle'
                      }`}
                    >
                      <span className="block text-xs font-medium text-ink">
                        {option.title}
                      </span>
                      <span className="mt-1 block text-[11px] leading-snug text-ink-3">
                        {option.detail}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex flex-col gap-2">
                <span className="field-label">
                  Dirección IP
                </span>
                <input
                  className="field-input font-mono"
                  value={rdpIp}
                  onChange={(event) => setRdpIp(event.target.value)}
                  placeholder="192.168.0.10"
                  disabled={rdpMode === 2}
                />
              </label>

              <label className="flex flex-col gap-2">
                <span className="field-label">
                  Días de historial
                </span>
                <input
                  className="field-input font-mono tabular-nums"
                  type="number"
                  min={1}
                  value={rdpDays}
                  onChange={(event) => setRdpDays(Number(event.target.value) || 1)}
                  disabled={rdpMode === 3}
                />
              </label>

              <label className="flex flex-col gap-2">
                <span className="field-label">
                  Horas recientes
                </span>
                <input
                  className="field-input font-mono tabular-nums"
                  type="number"
                  min={1}
                  value={rdpHours}
                  onChange={(event) => setRdpHours(Number(event.target.value) || 1)}
                  disabled={rdpMode !== 3}
                />
              </label>
            </div>

            {rdpError && (
              <div className="alert alert-danger">
                {rdpError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleFetchRdp}
                className="action-primary w-full sm:w-auto"
                disabled={isFetchingRdp}
              >
                {isFetchingRdp ? (
                  <>
                    <SpinnerIcon />
                    Consultando eventos RDP
                  </>
                ) : (
                  'Consultar conexiones'
                )}
              </button>
            </div>

            {rdpResult && (
              <div className="border-t border-line pt-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-base font-medium text-ink">
                      Registros encontrados ({formattedRdpItems.length})
                    </h2>
                    {rdpResult.message && (
                      <p className="mt-0.5 text-xs text-ink-3">
                        {rdpResult.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {[
                    ['Conexiones', formattedRdpItems.length],
                    ['IP distintas', new Set(formattedRdpItems.map((i) => i.IpAddress).filter(Boolean)).size],
                    ['Usuarios distintos', new Set(formattedRdpItems.map((i) => i.UserName).filter(Boolean)).size],
                  ].map(([label, value]) => (
                    <div key={label} className="panel-inset px-5 py-4">
                      <p className="text-xs font-medium text-ink-3">{label}</p>
                      <p className="mt-1 font-mono text-3xl font-medium tabular-nums text-ink">{value}</p>
                    </div>
                  ))}
                </div>

                {rdpResult.warnings.length > 0 && (
                  <div className="alert alert-warn">
                    <ul className="list-disc pl-4 space-y-1">
                      {rdpResult.warnings.map((warning, index) => (
                        <li key={`${warning}-${index}`}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {formattedRdpItems.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-line">
                    <table className="min-w-full divide-y divide-line text-xs">
                      <thead className="bg-subtle">
                        <tr>
                          <th className="px-4 py-3 text-left font-medium text-ink-2">
                            Fecha y hora
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-ink-2">
                            Dirección IP
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-ink-2">
                            Usuario
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-ink-2">
                            Origen
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line bg-panel">
                        {formattedRdpItems.map((item, index) => (
                          <tr
                            key={`${item.IpAddress}-${item.TimeCreated}-${index}`}
                            className="hover:bg-subtle"
                          >
                            <td className="px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums">
                              {item.TimeCreatedLocal}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-mono text-ink">
                              {item.IpAddress || 'Sin dato'}
                            </td>
                            <td className="px-4 py-3 text-ink">
                              {item.UserName || 'Sin dato'}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                              {item.SourceLog || 'Sin dato'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-ink-3">
                    No se encontraron registros RDP para los parámetros seleccionados.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {activePanel === 'shutdown' && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-line pb-4">
              <h1 className="text-xl font-medium tracking-tight text-ink">
                Último apagado o reinicio
              </h1>
              <p className="mt-1 text-sm text-ink-2 max-w-2xl">
                Inspecciona el evento 1074 en el registro System mediante <code className="font-mono text-xs text-accent-text">Get-WinEvent</code> para identificar cuándo y quién inició el último apagado.
              </p>
            </div>

            {shutdownError && (
              <div className="alert alert-danger">
                {shutdownError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleFetchShutdown}
                className="action-primary w-full sm:w-auto"
                disabled={isFetchingShutdown}
              >
                {isFetchingShutdown ? (
                  <>
                    <SpinnerIcon />
                    Consultando registro System
                  </>
                ) : (
                  'Consultar evento 1074'
                )}
              </button>
            </div>

            {shutdownResult && (
              <div className="border-t border-line pt-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-medium text-ink">
                    Detalle del evento
                  </h2>
                  <span
                    className={`badge ${
                      shutdownResult.status === 'found'
                        ? 'badge-ok'
                        : ''
                    }`}
                  >
                    {shutdownResult.status === 'found' ? 'Evento encontrado' : 'Sin registros'}
                  </span>
                </div>

                {shutdownResult.status === 'found' ? (
                  <div className="flex flex-col gap-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="panel-inset px-4 py-3">
                        <span className="block text-xs text-ink-3">Fecha y hora</span>
                        <span className="mt-1 block font-mono text-sm font-medium text-ink tabular-nums">
                          {formattedShutdownTime || 'Sin dato'}
                        </span>
                      </div>
                      <div className="panel-inset px-4 py-3">
                        <span className="block text-xs text-ink-3">Usuario responsable</span>
                        <span className="mt-1 block font-mono text-sm font-medium text-ink">
                          {shutdownResult.user || 'Sin dato'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="field-label mb-2">
                        Mensaje registrado
                      </p>
                      <pre className="panel-inset max-h-64 overflow-y-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-ink">
                        {shutdownResult.message || 'Sin detalles disponibles'}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-ink-3">
                    No se encontró ningún evento de apagado o reinicio con ID 1074 en el registro System.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

            </div>
          </main>
        </div>
      )}
    </div>
  )
}

export default App

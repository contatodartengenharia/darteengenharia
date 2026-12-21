import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Loader2, Send } from 'lucide-react'
import { contactSchema, type ContactSchema } from './contact.schema'
import { cn } from '@/lib/utils'

/* Formulário compacto, sobre o fundo azul do rodapé. */
export function ContactForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactSchema>({
    resolver: zodResolver(contactSchema),
  })

  const onSubmit = async (data: ContactSchema) => {
    try {
      const _gotcha = document.querySelector<HTMLInputElement>('input[name="_gotcha"]')?.value
      const res = await fetch('/api/contact.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, _gotcha }),
      })
      const result = await res.json()
      if (!res.ok || !result.ok) throw new Error('Falha no envio')
      toast.success('Mensagem enviada! Entraremos em contato em breve.')
      reset()
    } catch {
      toast.error('Erro ao enviar. Tente pelo WhatsApp.')
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate aria-label="Envie sua mensagem" className="flex flex-col gap-3">
      {/* honeypot — bots preenchem, humanos não */}
      <input type="text" name="_gotcha" tabIndex={-1} aria-hidden className="hidden" />

      <p className="text-[0.62rem] tracking-[0.18em] uppercase text-white/45">Envie sua mensagem</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field error={errors.name?.message}>
          <input
            {...register('name')}
            aria-label="Nome"
            autoComplete="name"
            placeholder="Seu nome"
            className={inputCls(!!errors.name)}
          />
        </Field>

        <Field error={errors.email?.message}>
          <input
            {...register('email')}
            type="email"
            aria-label="E-mail"
            autoComplete="email"
            placeholder="Seu e-mail"
            className={inputCls(!!errors.email)}
          />
        </Field>
      </div>

      <Field error={errors.message?.message}>
        <textarea
          {...register('message')}
          rows={3}
          aria-label="Mensagem"
          placeholder="Mensagem"
          className={cn(inputCls(!!errors.message), 'resize-none')}
        />
      </Field>

      <button
        type="submit"
        disabled={isSubmitting}
        className="self-end inline-flex items-center gap-2 px-5 py-[0.6rem] rounded-[6px] bg-white text-navy text-[0.78rem] font-medium transition-colors duration-200 hover:bg-gold hover:text-white disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isSubmitting
          ? <><Loader2 className="w-4 h-4 animate-spin" /> Enviando…</>
          : <><Send className="w-4 h-4" /> Enviar</>
        }
      </button>
    </form>
  )
}

// Texto de 16px no celular evita o zoom automático do iPhone ao tocar no campo.
function inputCls(hasError: boolean) {
  return cn(
    'w-full px-3 py-[0.6rem] bg-white/[0.06] border rounded-[6px] font-body text-[16px] sm:text-[0.82rem] text-white',
    'placeholder:text-white/40 outline-none transition-colors duration-200',
    hasError
      ? 'border-red-300 focus:border-red-200'
      : 'border-white/15 focus:border-gold'
  )
}

function Field({ error, children }: { error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      {children}
      {error && <span role="alert" className="text-[0.7rem] text-red-300">{error}</span>}
    </div>
  )
}

import { z } from 'zod'

export const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nome deve ter ao menos 2 caracteres')
    .max(100, 'Nome muito longo'),
  email: z
    .string()
    .email('E-mail inválido')
    .max(150, 'E-mail muito longo'),
  phone: z
    .string()
    .max(30, 'Telefone muito longo')
    .optional(),
  message: z
    .string()
    .trim()
    .min(10, 'Mensagem deve ter ao menos 10 caracteres')
    .max(3000, 'Mensagem muito longa'),
})

export type ContactSchema = z.infer<typeof contactSchema>

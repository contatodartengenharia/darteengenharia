import { ContactForm } from '@/components/forms/ContactForm'

export function Contact() {
  return (
    <section id="orcamento" className="py-[5.5rem] bg-sand" aria-labelledby="contact-title">
      <div className="container-app">
        <header className="text-center mb-10">
          <h2 id="contact-title" className="section-title">Envie sua mensagem</h2>
          <p className="text-[0.85rem] text-muted mt-2">Conte sobre o seu imóvel ou obra e retornaremos o contato.</p>
        </header>
        <div className="max-w-[560px] mx-auto">
          <ContactForm />
        </div>
      </div>
    </section>
  )
}

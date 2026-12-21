# Publicar na Hostinger

## Antes
1. Confirmar o domínio. Se não for `darteeng.com.br`, alterar `.env.production` e `public/api/config.php`.
2. `npm run build` gera `darte-hostinger.zip` e mostra o código de instalação do painel.

## No hPanel
1. Plano de hospedagem ativo, com o domínio apontado para ele.
2. PHP 8.1 ou mais novo (Avançado → Configuração do PHP).
3. SSL ativado.
4. Criar a caixa de e-mail `contato@` do domínio.
5. Gerenciador de Arquivos → `public_html`: apagar o `default.php`, enviar o `.zip` e extrair ali dentro.
6. Abrir `https://SEU-DOMINIO/admin/`, informar o código e criar a senha.

## Testar
- [ ] Site abre com https; serviços e galerias aparecem
- [ ] Enviar uma mensagem pelo formulário e vê-la no painel (e no e-mail)
- [ ] Editar um serviço e trocar uma foto; conferir no site
- [ ] `https://SEU-DOMINIO/api/seed.json` abre; a pasta `darte-data` NÃO abre pelo navegador

## Depois
- Os dados ficam em `darte-data`, ao lado de `public_html` (mensagens, senha e textos). Faça cópia junto com `public_html/uploads`.
- Para atualizar o site, extraia o novo `.zip` por cima. Não apague `uploads` nem `darte-data`.
- Esqueceu a senha: apague `darte-data/admin.json` e refaça o primeiro acesso.

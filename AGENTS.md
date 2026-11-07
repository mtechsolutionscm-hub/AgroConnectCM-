<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Marketing emails go through Hostinger SMTP via worker-mailer (src/lib/mailer.server.ts), sent in small client-driven batches — Worker time limits and Hostinger rate caps.
- New-item notifications come from the DB trigger notify_all_on_new_item, which skips institution accounts — institutions only get what admins send.
- Share listing minimum validation between cart, checkout and server order creation so updated seller/admin limits cannot be bypassed.
- Product photos use storage resize variants via EcoImage with original-image fallback, keeping signed access and reducing mobile transfers.
- AgriBot uses the shared OpenRouter completion with freeOnly and returns the AI SDK UI stream without a paid probe or a second model call.

import { useId, useState } from 'react';
import { Icon } from '../ui.jsx';
import { useTranslation } from '../i18n/context.jsx';

// Campo de senha com botão para exibir/ocultar o que foi digitado, para
// conferir a senha antes de enviar (pedido da reunião). Repassa `id` e os
// demais atributos ao <input>, então funciona dentro de <Field>.
export function PasswordInput({ id, ...props }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const inputId = id || generatedId;
  return <div className="login-password">
    <input {...props} id={inputId} type={visible ? 'text' : 'password'} />
    <button className="br-button circle" type="button" aria-label={visible ? t('login.hidePassword') : t('login.showPassword')} aria-pressed={visible} aria-controls={inputId} onClick={() => setVisible(!visible)}>
      <Icon name={visible ? 'eyeOff' : 'eye'} size={16} />
    </button>
  </div>;
}

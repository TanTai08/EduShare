// Quản lý dữ liệu và thao tác trên biểu mẫu xác thực.
import { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { emptyEducation, type EducationDraft } from '../academic/EducationFields';

export function useAuthForm() {
  const { signIn } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [registrationStep, setRegistrationStep] = useState<1 | 2>(1);
  const [registration, setRegistration] = useState<EducationDraft>(emptyEducation);
  function clearSecrets() {
    setPassword(''); setConfirmation('');
  }

  async function submitAuth(register: boolean) {
    if (register && password !== confirmation) throw new Error('Mật khẩu xác nhận chưa khớp.');
    if (register && !registration.schoolId) throw new Error('Vui lòng chọn khu vực và trường.');
    const response = register
      ? await signIn('register', { name, email, password, ...registration })
      : await signIn('login', { email, password });
    setRegistration(emptyEducation);
    clearSecrets();
    return response;
  }

  return { name, setName, email, setEmail, password, setPassword, confirmation, setConfirmation,
    registration, setRegistration, registrationStep, setRegistrationStep, clearSecrets, submitAuth };
}

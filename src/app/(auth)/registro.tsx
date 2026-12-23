import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { GoogleButton } from '@/components/GoogleButton';
import { Logo } from '@/components/Logo';
import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { authErrorMessage } from '@/features/auth/AuthProvider';
import { signupSchema, type SignupValues } from '@/features/auth/schemas';
import { supabase } from '@/lib/supabase/client';
import { spacing, useTheme } from '@/theme';

export default function SignupScreen() {
  const { colors } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', password: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const { data, error: e } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: { data: { display_name: values.name } },
    });
    if (e) {
      setError(authErrorMessage(e.message));
      return;
    }
    if (data.user) {
      // El trigger crea el perfil; guardamos el nombre si ya hay sesión
      if (data.session) {
        await supabase
          .from('profiles')
          .update({ display_name: values.name })
          .eq('user_id', data.user.id);
      } else {
        setInfo('Te mandamos un correo para confirmar tu cuenta. Después inicia sesión.');
      }
    }
  });

  const fields: { name: keyof SignupValues; label: string; secure?: boolean }[] = [
    { name: 'name', label: 'Tu nombre' },
    { name: 'email', label: 'Correo' },
    { name: 'password', label: 'Contraseña (mínimo 8)', secure: true },
    { name: 'confirm', label: 'Repite la contraseña', secure: true },
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen contentStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg }}>
          <Logo size={64} />
          <T variant="title">Crea tu cuenta</T>
          <T variant="caption" align="center">
            En 2 minutos sabrás cuánto puedes gastar hasta tu siguiente pago.
          </T>
        </View>
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
        {info ? <Banner tone="primary" icon="mail" title={info} /> : null}
        {fields.map((f) => (
          <Controller
            key={f.name}
            control={control}
            name={f.name}
            render={({ field, fieldState }) => (
              <Field
                label={f.label}
                secureTextEntry={f.secure}
                autoCapitalize={f.name === 'name' ? 'words' : 'none'}
                keyboardType={f.name === 'email' ? 'email-address' : 'default'}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
        ))}
        <Button title="Crear cuenta" onPress={onSubmit} loading={formState.isSubmitting} />
        <GoogleButton />
        <View style={{ alignItems: 'center' }}>
          <Link style={{ padding: spacing.md }} href="/login">
            <T color={colors.link} style={{ fontWeight: '700' }}>
              Ya tengo cuenta
            </T>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

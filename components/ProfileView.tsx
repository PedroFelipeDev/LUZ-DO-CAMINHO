import React, { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { getProfileStats, ProfileStats } from '../services/api';
import { isEmbeddedAvatar, migrateEmbeddedAvatar, uploadAvatar } from '../services/avatar';
import { authErrorMessage } from '../services/authErrors';
import { prefersDark, saveTheme } from '../services/theme';
import AuthView from './AuthView';
import DataSettings from './DataSettings';
import { isLeakedPassword, LEAKED_PASSWORD_MESSAGE, MIN_PASSWORD_LENGTH } from '../services/passwordCheck';
import { HelpDialog, PrivacyDialog } from './InfoDialogs';
import Modal from './Modal';

const ProfileView: React.FC = () => {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [statsFailed, setStatsFailed] = useState(false);
    const [stats, setStats] = useState<ProfileStats>({ favoritesCount: 0, streakDays: 0 });

    const [settingsOpen, setSettingsOpen] = useState(false);
    const [infoOpen, setInfoOpen] = useState<'privacy' | 'help' | null>(null);
    const [emailInput, setEmailInput] = useState("");
    const [passwordInput, setPasswordInput] = useState("");
    const [avatarInput, setAvatarInput] = useState("");
    const [updatingEmail, setUpdatingEmail] = useState(false);
    const [updatingPassword, setUpdatingPassword] = useState(false);
    const [updatingAvatar, setUpdatingAvatar] = useState(false);

    const [isDarkTheme, setIsDarkTheme] = useState(prefersDark);

    // Values, not the user object: the session is renewed whenever the tab regains focus,
    // and that must not erase an address being typed
    const userId = user?.id;
    const savedEmail = user?.email ?? "";
    const savedAvatar = user?.user_metadata?.avatar_url || user?.user_metadata?.picture || "";
    useEffect(() => setEmailInput(savedEmail), [savedEmail]);
    useEffect(() => setAvatarInput(savedAvatar), [savedAvatar]);

    const changeThemeMode = (mode: 'light' | 'dark') => {
        saveTheme(mode === 'dark');
        setIsDarkTheme(mode === 'dark');
    };

    useEffect(() => {
        // Check active session
        supabase.auth.getSession().then(({ data: { session } }) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        // Listen for changes
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        return () => subscription.unsubscribe();
    }, []);

    // Photos embedded by older versions make every request larger; move them to storage once
    const embeddedAvatar = isEmbeddedAvatar(user?.user_metadata?.avatar_url) ? user.user_metadata.avatar_url : null;
    useEffect(() => {
        if (embeddedAvatar) {
            migrateEmbeddedAvatar(embeddedAvatar).catch(err => console.error("Failed to move profile photo", err));
        }
    }, [embeddedAvatar]);

    // Load Stats when user is available
    useEffect(() => {
        if (userId) {
            getProfileStats()
                .then(result => {
                    setStats(result);
                    setStatsFailed(false);
                })
                .catch(err => {
                    console.error("Failed to load profile stats", err);
                    setStatsFailed(true);
                });
        }
    }, [userId]);

    const handleLogout = async () => {
        try {
            // Log out only local session to avoid global 403 blocks from Supabase router
            await supabase.auth.signOut({ scope: 'local' });
        } catch (error) {
            console.error("Logout failed", error);
        } finally {
            // Manual Fallback: force delete all local Supabase auth tokens so user session is fully cleared
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (key && (key.startsWith('sb-') || key.includes('supabase.auth.token'))) {
                    localStorage.removeItem(key);
                }
            }
            setUser(null);
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user) return;

        setUpdatingAvatar(true);
        try {
            // updateUser notifies onAuthStateChange, which refreshes the displayed user
            setAvatarInput(await uploadAvatar(file));
            alert("Foto de perfil atualizada com sucesso!");
        } catch (error) {
            console.error(error);
            alert("Não foi possível atualizar a foto. Confira se é um arquivo PNG, JPG ou WEBP e tente novamente.");
        } finally {
            setUpdatingAvatar(false);
            e.target.value = "";
        }
    };

    const handleUpdateEmail = async () => {
        if (!user) return;
        setUpdatingEmail(true);
        try {
            const { error } = await supabase.auth.updateUser({
                email: emailInput.trim()
            });
            if (error) throw error;
            alert("Falta confirmar! Enviamos um link para o e-mail antigo e para o novo. O endereço só muda depois da confirmação.");
        } catch (error) {
            console.error(error);
            alert(authErrorMessage(error, "Não foi possível alterar o e-mail. Tente novamente."));
        } finally {
            setUpdatingEmail(false);
        }
    };

    const handleUpdatePassword = async () => {
        if (!user) return;
        setUpdatingPassword(true);
        try {
            if (await isLeakedPassword(passwordInput)) return alert(LEAKED_PASSWORD_MESSAGE);
            const { error } = await supabase.auth.updateUser({
                password: passwordInput
            });
            if (error) throw error;
            alert("Senha atualizada com sucesso!");
            setPasswordInput("");
        } catch (error) {
            console.error(error);
            alert(authErrorMessage(error, "Não foi possível alterar a senha. Tente novamente."));
        } finally {
            setUpdatingPassword(false);
        }
    };

    if (loading) {
        return (
            <div className="flex h-full items-center justify-center bg-background-light dark:bg-background-dark">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (!user) {
        return <AuthView />;
    }

    // Helper to safely get user data
    const photoURL = user.user_metadata?.avatar_url || user.user_metadata?.picture;
    const displayName = user.user_metadata?.full_name || user.user_metadata?.name || "Viajante";

    return (
        <div className="flex flex-col h-full bg-background-light dark:bg-background-dark animate-in fade-in duration-300">
            {/* Top Bar relative to component */}
            <div className="pt-8 pb-6 px-6 relative">
                <h1 className="text-2xl font-bold text-[#1c1a0d] dark:text-white mb-1 font-serif">Meu Perfil</h1>
                <p className="text-gray-600 dark:text-gray-400 text-sm">Gerencie sua conta e preferências</p>
            </div>

            <main className="flex-1 px-6 pb-24 overflow-y-auto custom-scrollbar">
                <div className="space-y-6">
                    {/* User Card */}
                    <div className="bg-white dark:bg-white/5 p-6 rounded-2xl border border-gray-100 dark:border-white/10 flex items-center gap-4 shadow-sm">
                        {photoURL ? (
                            <img
                                src={photoURL}
                                alt={displayName}
                                className="w-16 h-16 rounded-full border-2 border-primary object-cover"
                            />
                        ) : (
                            <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center text-gold dark:text-primary border-2 border-primary/50">
                                <span aria-hidden="true" className="material-symbols-outlined text-3xl">person</span>
                            </div>
                        )}

                        <div>
                            <h2 className="text-lg font-bold text-[#1c1a0d] dark:text-white leading-tight">
                                {displayName}
                            </h2>
                            <p className="text-sm text-gray-600 dark:text-gray-400">{user.email}</p>
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4 w-full">
                        <div className="bg-white dark:bg-white/5 rounded-2xl p-4 border border-gray-100 dark:border-white/10 text-center shadow-sm">
                            <p className="text-3xl font-bold text-[#1c1a0d] dark:text-[#fcfbf8] mb-1">{statsFailed ? '–' : stats.streakDays}</p>
                            <p className="text-xs text-gray-600 dark:text-[#fcfbf8]/60 uppercase tracking-widest">Dias Consecutivos</p>
                        </div>
                        <div className="bg-white dark:bg-white/5 rounded-2xl p-4 border border-gray-100 dark:border-white/10 text-center shadow-sm">
                            <p className="text-3xl font-bold text-[#1c1a0d] dark:text-[#fcfbf8] mb-1">{statsFailed ? '–' : stats.favoritesCount}</p>
                            <p className="text-xs text-gray-600 dark:text-[#fcfbf8]/60 uppercase tracking-widest">Favoritos</p>
                        </div>
                    </div>

                    {/* Settings List */}
                    <div className="bg-white dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/10 overflow-hidden shadow-sm">
                        <button
                            onClick={() => setSettingsOpen(true)}
                            className="w-full p-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-white/5 transition-colors border-b border-gray-100 dark:border-white/5 group"
                        >
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-gray-100 dark:bg-white/5 rounded-lg group-hover:bg-primary/10 group-hover:text-gold dark:group-hover:text-primary transition-colors">
                                    <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 group-hover:text-gold dark:group-hover:text-primary">settings</span>
                                </div>
                                <span className="text-[#1c1a0d] dark:text-white font-medium">Configurações</span>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 text-sm">arrow_forward_ios</span>
                        </button>
                        <button type="button" onClick={() => setInfoOpen('privacy')} className="w-full p-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-white/5 transition-colors border-b border-gray-100 dark:border-white/5 group">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-gray-100 dark:bg-white/5 rounded-lg group-hover:bg-primary/10 group-hover:text-gold dark:group-hover:text-primary transition-colors">
                                    <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 group-hover:text-gold dark:group-hover:text-primary">shield</span>
                                </div>
                                <span className="text-[#1c1a0d] dark:text-white font-medium">Privacidade</span>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 text-sm">arrow_forward_ios</span>
                        </button>
                        <button type="button" onClick={() => setInfoOpen('help')} className="w-full p-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-white/5 transition-colors group">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-gray-100 dark:bg-white/5 rounded-lg group-hover:bg-primary/10 group-hover:text-gold dark:group-hover:text-primary transition-colors">
                                    <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 group-hover:text-gold dark:group-hover:text-primary">help</span>
                                </div>
                                <span className="text-[#1c1a0d] dark:text-white font-medium">Ajuda</span>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 text-sm">arrow_forward_ios</span>
                        </button>
                    </div>

                    {/* Logout Button */}
                    <button
                        onClick={handleLogout}
                        className="w-full py-4 rounded-xl border border-red-200 dark:border-red-900/30 text-red-700 dark:text-red-400 font-bold hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors flex items-center justify-center gap-2"
                    >
                        <span aria-hidden="true" className="material-symbols-outlined">logout</span>
                        Sair da Conta
                    </button>

                    <p className="text-center text-xs text-gray-600 dark:text-gray-400">Versão 1.0.0</p>
                </div>
            </main>

            {infoOpen === 'privacy' && <PrivacyDialog onClose={() => setInfoOpen(null)} />}
            {infoOpen === 'help' && <HelpDialog onClose={() => setInfoOpen(null)} />}

            {/* Settings Sub-View Overlay */}
            {settingsOpen && (
                <Modal
                    labelledBy="settings-title"
                    onClose={() => setSettingsOpen(false)}
                    overlayClassName="absolute inset-0 z-50"
                    className="h-full bg-background-light dark:bg-background-dark flex flex-col animate-in slide-in-from-right duration-300"
                >
                    {/* Settings Header */}
                    <div className="flex items-center gap-3 p-6 border-b border-gray-100 dark:border-white/5">
                        <button
                            type="button"
                            aria-label="Voltar ao perfil"
                            onClick={() => setSettingsOpen(false)}
                            className="p-1.5 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full transition-colors flex items-center justify-center text-gray-600 dark:text-gray-400"
                        >
                            <span aria-hidden="true" className="material-symbols-outlined text-2xl font-bold">arrow_back</span>
                        </button>
                        <div>
                            <h2 id="settings-title" className="text-xl font-bold text-[#1c1a0d] dark:text-white font-serif">Configurações</h2>
                            <p className="text-xs text-gray-600 dark:text-gray-400">Edite suas credenciais e preferências</p>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto px-6 pt-4 pb-28 space-y-6 custom-scrollbar">
                        {/* Tema Mode Toggle Section */}
                        <div className="space-y-2">
                            <h3 className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">Aparência do Aplicativo</h3>
                            <div className="bg-gray-100 dark:bg-white/5 p-1 rounded-xl flex gap-1 border border-gray-200/50 dark:border-white/5">
                                <button
                                    aria-pressed={!isDarkTheme}
                                    onClick={() => changeThemeMode('light')}
                                    className={`flex-1 py-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                                        !isDarkTheme 
                                            ? 'bg-white text-[#1c1a0d] shadow-sm' 
                                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-800'
                                    }`}
                                >
                                    <span aria-hidden="true" className="material-symbols-outlined text-sm">light_mode</span>
                                    Modo Claro
                                </button>
                                <button
                                    aria-pressed={isDarkTheme}
                                    onClick={() => changeThemeMode('dark')}
                                    className={`flex-1 py-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                                        isDarkTheme 
                                            ? 'bg-[#332e18] text-white shadow-sm' 
                                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-800'
                                    }`}
                                >
                                    <span aria-hidden="true" className="material-symbols-outlined text-sm">dark_mode</span>
                                    Modo Escuro
                                </button>
                            </div>
                        </div>

                        {/* Foto de Perfil Section */}
                        <div className="space-y-4 p-4 bg-white dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl">
                            <h3 className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">Foto de Perfil</h3>
                            <div className="flex flex-col items-center gap-4 text-center">
                                <div className="relative">
                                    {avatarInput ? (
                                        <img
                                            src={avatarInput}
                                            alt="Prévia Avatar"
                                            className="w-24 h-24 rounded-full border-4 border-primary object-cover shadow-md"
                                        />
                                    ) : (
                                        <div className="w-24 h-24 rounded-full bg-primary/20 flex items-center justify-center text-gold dark:text-primary border-4 border-primary/50 shadow-md">
                                            <span aria-hidden="true" className="material-symbols-outlined text-5xl">person</span>
                                        </div>
                                    )}
                                    {updatingAvatar && (
                                        <div className="absolute inset-0 bg-black/45 rounded-full flex items-center justify-center backdrop-blur-[1px]">
                                            <div className="animate-spin rounded-full h-7 w-7 border-t-2 border-b-2 border-primary"></div>
                                        </div>
                                    )}
                                </div>

                                <div className="w-full space-y-2">
                                    <label className="inline-flex items-center gap-2 bg-[#1c1a0d] dark:bg-white text-white dark:text-[#1c1a0d] px-4 py-2.5 rounded-xl font-bold text-xs cursor-pointer shadow-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold hover:opacity-90 transition-all active:scale-95">
                                        <span aria-hidden="true" className="material-symbols-outlined text-sm">upload</span>
                                        Selecionar Foto do Aparelho
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={handleFileChange}
                                            disabled={updatingAvatar}
                                            className="sr-only"
                                        />
                                    </label>
                                    <p className="text-[10px] text-gray-600 dark:text-gray-400">Suporta arquivos PNG, JPG ou WEBP. A foto é ajustada automaticamente.</p>
                                </div>
                            </div>
                        </div>

                        {/* Credenciais Section */}
                        <div className="space-y-4 p-4 bg-white dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl">
                            <h3 className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">Configurações de Acesso</h3>
                            
                            {/* Email Edit */}
                            <div className="space-y-1.5 border-b border-gray-100 dark:border-white/5 pb-4">
                                <label htmlFor="settings-email" className="text-[10px] text-gray-600 dark:text-gray-400 uppercase font-bold">Endereço de E-mail</label>
                                <div className="flex gap-2">
                                    <input
                                        id="settings-email"
                                        type="email"
                                        autoComplete="email"
                                        value={emailInput}
                                        onChange={(e) => setEmailInput(e.target.value)}
                                        className="flex-1 text-xs bg-gray-50 dark:bg-black/10 border border-gray-200 dark:border-white/10 p-2.5 rounded-xl text-[#1c1a0d] dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:border-primary"
                                    />
                                    <button
                                        onClick={handleUpdateEmail}
                                        disabled={updatingEmail || !emailInput.trim() || emailInput.trim() === user.email}
                                        className="bg-[#1c1a0d] dark:bg-white text-white dark:text-[#1c1a0d] font-bold text-xs px-3.5 rounded-xl hover:opacity-90 transition-all active:scale-95 disabled:opacity-40"
                                    >
                                        {updatingEmail ? "..." : "Alterar"}
                                    </button>
                                </div>
                            </div>

                            {/* Password Edit */}
                            <div className="space-y-1.5 pt-1">
                                <label htmlFor="settings-password" className="text-[10px] text-gray-600 dark:text-gray-400 uppercase font-bold">Nova Senha</label>
                                <div className="flex gap-2">
                                    <input
                                        id="settings-password"
                                        type="password"
                                        autoComplete="new-password"
                                        value={passwordInput}
                                        onChange={(e) => setPasswordInput(e.target.value)}
                                        placeholder={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres`}
                                        className="flex-1 text-xs bg-gray-50 dark:bg-black/10 border border-gray-200 dark:border-white/10 p-2.5 rounded-xl text-[#1c1a0d] dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:border-primary"
                                    />
                                    <button
                                        onClick={handleUpdatePassword}
                                        disabled={updatingPassword || passwordInput.length < MIN_PASSWORD_LENGTH}
                                        className="bg-[#1c1a0d] dark:bg-white text-white dark:text-[#1c1a0d] font-bold text-xs px-3.5 rounded-xl hover:opacity-90 transition-all active:scale-95 disabled:opacity-40"
                                    >
                                        {updatingPassword ? "..." : "Alterar"}
                                    </button>
                                </div>
                            </div>
                        </div>
                        <DataSettings
                            onDeleted={() => {
                                setSettingsOpen(false);
                                handleLogout();
                                alert("Sua conta e seus dados foram excluídos.");
                            }}
                        />
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default ProfileView;

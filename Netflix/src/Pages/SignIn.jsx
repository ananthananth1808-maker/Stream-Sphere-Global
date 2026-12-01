import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authstore';

const SignIn = () => {
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const { signin, authLoading, error } = useAuthStore();

    const handleSignin = async (e) => {
        e.preventDefault();
        try {
            if (await signin(email, password)) {
                navigate("/profiles");
            }
        } catch (error) {
            console.error("Login failed:", error);
        }
    }

    return (
        <div className='min-h-screen bg-[#FDFDFF] relative flex flex-col items-center justify-center px-4 overflow-hidden'>
            {/* Enhanced Particle Field */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-[15%] left-[5%] w-[70%] h-[70%] bg-[radial-gradient(circle,_#e50914_0.8px,_transparent_0.8px)] bg-[length:32px_32px] rounded-full opacity-20"></div>
                <div className="absolute top-[35%] right-[2%] w-[50%] h-[50%] bg-[radial-gradient(circle,_#3b82f6_1.2px,_transparent_1.2px)] bg-[length:40px_40px] rounded-full opacity-20"></div>
                <div className="absolute bottom-[5%] left-[25%] w-[60%] h-[60%] bg-[radial-gradient(circle,_#9333ea_1px,_transparent_1px)] bg-[length:36px_36px] rounded-full opacity-20"></div>

                {/* Floating Soft Glows */}
                <div className="absolute top-[20%] left-[20%] w-[300px] h-[300px] bg-red-100/30 rounded-full blur-[100px] animate-pulse"></div>
                <div className="absolute bottom-[20%] right-[10%] w-[400px] h-[400px] bg-blue-100/30 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '2s' }}></div>
            </div>

            <div className='relative z-10 w-full max-w-md'>
                {/* Container Aura Glow */}
                <div className="absolute inset-0 bg-gradient-to-br from-red-50 to-blue-50 blur-3xl opacity-50 -z-10 transform scale-110"></div>

                <div className='bg-white/90 backdrop-blur-3xl rounded-[32px] p-10 md:p-14 border border-white/40 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.08),0_0_1px_rgba(0,0,0,0.1)]'>
                    <h1 className='text-4xl font-[900] mb-10 tracking-tight text-center uppercase leading-[1.1]'>
                        <span className="bg-gradient-to-r from-[#e50914] via-[#3b82f6] to-[#9333ea] bg-clip-text text-transparent">Endless Scrolling</span>
                        <br />
                        <span className="text-[#1a1a1a]">Ends Here</span>
                    </h1>

                    <form onSubmit={handleSignin} className='flex flex-col space-y-6'>
                        <div className="space-y-1.5">
                            <label className="text-gray-500 text-xs ml-1 font-bold uppercase tracking-widest">Email</label>
                            <input
                                type="email"
                                placeholder='name@example.com'
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className='w-full bg-gray-50/50 border border-gray-200 text-gray-900 rounded-2xl px-6 py-4.5 text-base outline-none focus:bg-white focus:border-[#3b82f6] focus:ring-4 focus:ring-blue-500/5 transition-all placeholder:text-gray-400'
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-gray-500 text-xs ml-1 font-bold uppercase tracking-widest">Password</label>
                            <input
                                type="password"
                                placeholder='••••••••'
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className='w-full bg-gray-50/50 border border-gray-200 text-gray-900 rounded-2xl px-6 py-4.5 text-base outline-none focus:bg-white focus:border-[#3b82f6] focus:ring-4 focus:ring-blue-500/5 transition-all placeholder:text-gray-400'
                                required
                            />
                        </div>

                        {error && <p className='text-red-500 text-sm font-semibold bg-red-50 px-4 py-3 rounded-xl border border-red-100 animate-shake'>{error}</p>}

                        <button
                            type="submit"
                            disabled={authLoading}
                            className='w-full bg-[#111] text-white py-5 rounded-2xl font-bold text-lg mt-4 hover:bg-black hover:shadow-[0_20px_40px_-10px_rgba(0,0,0,0.3)] hover:-translate-y-0.5 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3 overflow-hidden group relative'
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            {authLoading ? (
                                <><div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> Signing In...</>
                            ) : 'Sign In'}
                        </button>
                    </form>

                    <div className='mt-12 text-center border-t border-gray-100 pt-10'>
                        <p className="text-gray-400 font-medium">New around here? <br /> <span onClick={() => navigate("/signup")} className='text-black font-black cursor-pointer hover:underline underline-offset-4 decoration-2 decoration-[#e50914]'>Create account</span></p>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default SignIn
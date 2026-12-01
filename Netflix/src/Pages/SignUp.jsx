import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom';
import useAuthStore from "../store/authstore";

const SignUp = () => {
    const navigate = useNavigate();
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const { signup, authLoading, error } = useAuthStore();

    const handleSignup = async (e) => {
        e.preventDefault();
        try {
            if (await signup(username, email, password)) {
                navigate("/profiles");
            }
        } catch (error) {
            console.error("Signup failed:", error);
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
                <div className="absolute top-[10%] right-[15%] w-[350px] h-[350px] bg-purple-100/30 rounded-full blur-[110px] animate-pulse"></div>
                <div className="absolute bottom-[10%] left-[5%] w-[450px] h-[450px] bg-red-100/30 rounded-full blur-[130px] animate-pulse" style={{ animationDelay: '3s' }}></div>
            </div>

            <div className='relative z-10 w-full max-w-md'>
                {/* Container Aura Glow */}
                <div className="absolute inset-0 bg-gradient-to-tr from-purple-50 to-red-50 blur-3xl opacity-50 -z-10 transform scale-110"></div>

                <div className='bg-white/90 backdrop-blur-3xl rounded-[32px] p-10 md:p-14 border border-white/40 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.08),0_0_1px_rgba(0,0,0,0.1)]'>
                    <h1 className='text-4xl font-[900] mb-2 tracking-tight text-center uppercase leading-none'>
                        <span className="bg-gradient-to-r from-[#9333ea] via-[#e50914] to-[#f59e0b] bg-clip-text text-transparent italic">Start</span>
                        <br />
                        <span className="text-[#1a1a1a]">Liftoff</span>
                    </h1>
                    <p className="text-gray-400 text-center text-sm font-bold uppercase tracking-widest mb-10 opacity-60 italic">Join the next generation</p>

                    <form onSubmit={handleSignup} className='flex flex-col space-y-6'>
                        <div className="space-y-1.5">
                            <label className="text-gray-500 text-xs ml-1 font-bold uppercase tracking-widest">Username</label>
                            <input
                                type="text"
                                placeholder='Your name'
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className='w-full bg-gray-50/50 border border-gray-200 text-gray-900 rounded-2xl px-6 py-4 text-base outline-none focus:bg-white focus:border-[#e50914] focus:ring-4 focus:ring-red-500/5 transition-all placeholder:text-gray-400'
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-gray-500 text-xs ml-1 font-bold uppercase tracking-widest">Email Address</label>
                            <input
                                type="email"
                                placeholder='name@example.com'
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className='w-full bg-gray-50/50 border border-gray-200 text-gray-900 rounded-2xl px-6 py-4 text-base outline-none focus:bg-white focus:border-[#e50914] focus:ring-4 focus:ring-red-500/5 transition-all placeholder:text-gray-400'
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
                                className='w-full bg-gray-50/50 border border-gray-200 text-gray-900 rounded-2xl px-6 py-4 text-base outline-none focus:bg-white focus:border-[#e50914] focus:ring-4 focus:ring-red-500/5 transition-all placeholder:text-gray-400'
                                required
                            />
                        </div>

                        {error && <p className='text-red-500 text-sm font-semibold bg-red-50 px-4 py-3 rounded-xl border border-red-100 animate-shake'>{error}</p>}

                        <button
                            type="submit"
                            disabled={authLoading}
                            className='w-full bg-[#111] text-white py-5 rounded-2xl font-bold text-lg mt-4 hover:bg-black hover:shadow-[0_20px_40px_-10px_rgba(0,0,0,0.3)] hover:-translate-y-0.5 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3 group relative overflow-hidden'
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            {authLoading ? (
                                <div className="flex items-center justify-center">
                                    <div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2"></div>
                                    Creating Account...
                                </div>
                            ) : 'Sign Up'}
                        </button>
                    </form>

                    <div className='mt-12 text-center border-t border-gray-100 pt-10'>
                        <p className="text-gray-400 font-medium">Already part of the fleet? <br /> <span onClick={() => navigate("/signin")} className='text-black font-black cursor-pointer hover:underline underline-offset-4 decoration-2 decoration-[#9333ea]'>Sign in</span></p>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default SignUp

import { Search } from 'lucide-react'
import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import useAuthStore from '../store/authstore'
import toast from 'react-hot-toast'
import logo from '../assets/logo.png'
import profile_img from '../assets/profile_img.png'
import streamsphereImg from '../assets/Streamsphere 1.png'

const Navbar = () => {
    const [searchTerm, setSearchTerm] = useState("");
    const [isScrolled, setIsScrolled] = useState(false);
    const [showNavbar, setShowNavbar] = useState(true);
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuthStore();

    // Pages where navbar should be hidden by default (except on hover)
    const hiddenNavbarPages = ['/faq', '/help', '/privacy', '/terms', '/contact', '/admin/contacts'];
    const isMoviePage = /^\/[a-z]+\/\d+/.test(location.pathname);
    const isHiddenPage = hiddenNavbarPages.includes(location.pathname) || isMoviePage;

    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 0);
        };
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    useEffect(() => {
        if (isHiddenPage) {
            setShowNavbar(false);
        } else {
            setShowNavbar(true);
        }
    }, [location.pathname, isHiddenPage]);

    const handleMouseEnter = () => {
        setShowNavbar(true);
    };

    const handleMouseLeave = () => {
        if (isHiddenPage) {
            setShowNavbar(false);
        }
    };

    const performSearch = () => {
        const query = searchTerm.trim();
        navigate(`/search?q=${encodeURIComponent(query)}`);
    };

    const handleLogout = async () => {
        const confirmed = await logout();
        if (!confirmed) {
            toast.error('Logout could not be confirmed. Your server session may remain active; reconnect and reload to verify sign-out.');
        }
    };

    const handleSearch = (e) => {
        if (e.key === "Enter") {
            performSearch();
        }
    };

    const isAuthPage = location.pathname === "/signin" || location.pathname === "/signup";

    return (
        <>
            {/* Hover trigger area */}
            {isHiddenPage && (
                <div
                    className="fixed top-0 left-0 right-0 h-16 z-[99]"
                    onMouseEnter={handleMouseEnter}
                />
            )}

            <nav 
                className={`flex justify-between items-center px-4 md:px-12 h-20 text-sm md:text-[15px] font-medium text-nowrap fixed top-0 left-0 right-0 z-[100] transition-all duration-500 ${
                    showNavbar ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0 pointer-events-none'
                } ${isScrolled ? 'bg-[#141414] shadow-2xl' : 'bg-gradient-to-b from-black/80 to-transparent'}`}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
                <div className='flex items-center space-x-8'>
                    <Link to={"/"} className="flex items-center gap-2 group">
                        <img src={streamsphereImg} alt="Stream Sphere" className="h-10 group-hover:scale-110 transition-transform"/>
                    </Link>

                    {!isAuthPage && user && (
                        <ul className='hidden lg:flex space-x-6 text-gray-200'>
                            <li className='cursor-pointer hover:text-white transition-colors'><Link to="/">Home</Link></li>
                            <li className='cursor-pointer hover:text-white transition-colors'><Link to="/mylist">My List</Link></li>
                            <li className='cursor-pointer hover:text-white transition-colors'><Link to="/tvshows">TV Shows</Link></li>
                            <li className='cursor-pointer hover:text-white transition-colors'><Link to="/movies">Movies</Link></li>
                            <li className='cursor-pointer hover:text-white transition-colors'><Link to="/new-popular">New & Popular</Link></li>
                        </ul>
                    )}
                </div>


                <div className='flex items-center space-x-4 relative'>
                    {user && (
                        <>
                            <div className='relative hidden sm:inline-flex group'>
                                <input
                                    type="text"
                                    placeholder='Titles, people, genres'
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    onKeyDown={handleSearch}
                                    className='bg-black/60 border border-white/20 focus:border-white px-4 py-1.5 rounded-sm lg:min-w-64 pr-10 outline-none transition-all placeholder:text-gray-400 text-xs md:text-sm focus:bg-black/90'
                                />
                                <Search
                                    onClick={performSearch}
                                    className='absolute top-2 right-3 w-4 h-4 text-gray-400 group-hover:text-white transition-colors cursor-pointer active:scale-95'
                                />
                            </div>
                            <Link to={user ? "/Ai-Recommendation" : "/signin"}>
                                <button className='bg-[#e50914] hover:bg-red-700 px-4 py-1.5 text-white cursor-pointer rounded-sm text-xs font-semibold' >AI Pick</button>
                            </Link>
                        </>
                    )}

                    {user && (
                        <Link to="/profiles">
                            <img src={profile_img} className='cursor-pointer h-8 w-8 rounded-sm hover:ring-2 ring-white transition-all' alt="Profile" />
                        </Link>
                    )}

                    {user ? (
                        <button
                            onClick={handleLogout}
                            className='text-gray-300 hover:text-white text-xs md:text-sm cursor-pointer ml-2'
                        >
                            Sign Out
                        </button>
                    ) : (
                        <Link to={"/signin"}>
                            <button className='bg-[#e50914] px-4 py-1.5 rounded-sm hover:bg-red-700 transition-colors'>Sign In</button>
                        </Link>
                    )}
                </div>
            </nav>
        </>
    )
}

export default Navbar
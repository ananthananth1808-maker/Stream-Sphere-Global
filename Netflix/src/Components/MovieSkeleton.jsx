const MovieSkeleton = () => {
    return (
        <div className='animate-pulse flex flex-col'>
            <div className='bg-gray-800 h-64 w-full rounded-md mb-2 border border-gray-700 shadow-lg'></div>
            <div className='h-4 bg-gray-800 rounded w-3/4 mb-2'></div>
            <div className='h-3 bg-gray-800 rounded w-1/2'></div>
        </div>
    );
};

export default MovieSkeleton;

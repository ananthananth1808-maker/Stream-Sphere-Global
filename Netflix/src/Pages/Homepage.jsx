import useAuthStore from '../store/authstore'
import Hero from '../Components/Hero'
import Card from '../Components/Card'

const Homepage = ({ type = "movie" }) => {
  const { watchlist } = useAuthStore();

  return (
    <div className='p-4 pt-4'>
      <Hero mediaType={type === "tv" ? "tv" : "movie"} />
      {watchlist && watchlist.length > 0 && type === "movie" && (
        <Card title="My List" data={watchlist} />
      )}

      {/* MOVIES VIEW */}
      {type === "movie" && (
        <>
          <Card title="Now Playing" category="now_playing" mediaType="movie" />
          <Card title="Top Rated" category="top_rated" mediaType="movie" />
          <Card title="Popular" category="popular" mediaType="movie" />
          <Card title="Upcoming" category="upcoming" mediaType="movie" />
        </>
      )}

      {/* TV SHOWS VIEW */}
      {type === "tv" && (
        <>
          <Card title="Airing Today" category="airing_today" mediaType="tv" />
          <Card title="On The Air" category="on_the_air" mediaType="tv" />
          <Card title="Popular TV Shows" category="popular" mediaType="tv" />
          <Card title="Top Rated TV Shows" category="top_rated" mediaType="tv" />
        </>
      )}

      {/* NEW & POPULAR VIEW (Trending) */}
      {type === "popular" && (
        <>
          <Card title="Trending Movies" category="trending/movie/day" mediaType="movie" />
          <Card title="Trending TV Shows" category="trending/tv/day" mediaType="tv" />
          <Card title="Top Rated Movies" category="top_rated" mediaType="movie" />
          <Card title="Top Rated TV Shows" category="top_rated" mediaType="tv" />
        </>
      )}
    </div>
  )
}

export default Homepage
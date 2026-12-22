import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import type { BirthdayNotification } from '../types'
import { Icon } from './Icon'
import { PetAvatar } from './PetAvatar'

/**
 * 誕生日のお知らせ。今日が誕生日の、フォローしている子を出す。1人もいなければ何も出さない。
 * 投稿がある子には、いちばん新しい投稿へのリンクを出す（そこでお祝いコメントを書く）
 */
export function BirthdayNotifications() {
  const [list, setList] = useState<BirthdayNotification[]>([])

  useEffect(() => {
    api
      .birthdays()
      .then(setList)
      .catch(() => setList([]))
  }, [])

  if (list.length === 0) return null

  return (
    <section className="card birthday-notifications" aria-label="誕生日のお知らせ">
      <ul>
        {list.map((n) => (
          <li key={n.id} className="birthday-item">
            <Link to={`/pets/${n.pet.id}`} className="birthday-pet">
              <PetAvatar pet={n.pet} size={40} />
              <span>
                <Icon name="cake" /> 今日は<strong>{n.pet.name}</strong>の誕生日
              </span>
            </Link>
            {n.latestPostId !== null && (
              <Link to={`/posts/${n.latestPostId}`} className="btn btn-secondary">
                最新の投稿でお祝いする
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
